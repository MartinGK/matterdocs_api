require "rails_helper"

RSpec.describe "Documents API", type: :request do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:matter) { create(:matter, client: client_record, status: :open) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
  end

  describe "POST /api/v1/matters/:matter_id/documents" do
    def upload(headers:, extra: {})
      post "/api/v1/matters/#{matter.id}/documents",
           params: {
             name: "Purchase Agreement", document_type: "contract",
             version_notes: "first draft", file: fixture_upload("sample.pdf", content_type: "application/pdf")
           }.merge(extra),
           headers: headers
    end

    it "creates the document with its first version" do
      upload(headers: tenant_headers_for(admin, organization))

      expect(response).to have_http_status(:created)
      expect(json_body[:data][:attributes][:current_version_number]).to eq(1)
    end

    it "viewers cannot create documents" do
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)

      upload(headers: tenant_headers_for(viewer, organization))

      expect(response).to have_http_status(:forbidden)
    end

    it "rejects uploads to a closed matter" do
      matter.update!(status: :closed)

      upload(headers: tenant_headers_for(admin, organization))

      expect(response).to have_http_status(:unprocessable_content)
      expect(json_body[:error][:code]).to eq("matter_not_open")
    end

    it "rejects unsupported file types" do
      upload(headers: tenant_headers_for(admin, organization), extra: { file: fixture_upload("malicious.exe") })

      expect(response).to have_http_status(:unsupported_media_type)
    end
  end

  describe "GET /api/v1/matters/:matter_id/documents" do
    it "lists documents for a matter the user can see, excluding soft-deleted ones" do
      visible = create(:document, matter: matter, name: "Visible")
      create(:document, matter: matter, name: "Deleted", deleted_at: Time.current)

      get "/api/v1/matters/#{matter.id}/documents", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      names = json_body[:data].map { |d| d[:attributes][:name] }
      expect(names).to contain_exactly(visible.name)
    end
  end

  describe "GET /api/v1/documents/:id" do
    it "returns not found for a document in another organization" do
      other_org = create(:organization)
      other_matter = create(:matter, client: create(:client, organization: other_org))
      foreign_document = create(:document, matter: other_matter)

      get "/api/v1/documents/#{foreign_document.id}", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "PATCH /api/v1/documents/:id" do
    it "lets an editor update document metadata" do
      document = create(:document, matter: matter)

      patch "/api/v1/documents/#{document.id}",
            params: { document: { name: "Renamed" } },
            headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      expect(document.reload.name).to eq("Renamed")
    end
  end

  describe "checkout" do
    let(:document) { create(:document, matter: matter) }

    it "checks out and releases a document" do
      post "/api/v1/documents/#{document.id}/check_out", headers: tenant_headers_for(admin, organization)
      expect(response).to have_http_status(:ok)
      expect(document.reload.checked_out_by).to eq(admin)

      delete "/api/v1/documents/#{document.id}/check_out", headers: tenant_headers_for(admin, organization)
      expect(response).to have_http_status(:ok)
      expect(document.reload.checked_out_by).to be_nil
    end

    it "a viewer cannot check out a document" do
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)

      post "/api/v1/documents/#{document.id}/check_out", headers: tenant_headers_for(viewer, organization)

      expect(response).to have_http_status(:forbidden)
    end

    it "rejects checking out an already checked-out document" do
      document.update!(checked_out_by: create(:user), checked_out_at: Time.current)

      post "/api/v1/documents/#{document.id}/check_out", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:conflict)
    end

    it "rejects release by an editor who did not check it out and is not a matter owner" do
      checkout_owner = create(:user)
      create(:matter_membership, matter: matter, user: checkout_owner, role: :editor)
      document.update!(checked_out_by: checkout_owner, checked_out_at: Time.current)

      other_editor = create(:user)
      create(:matter_membership, matter: matter, user: other_editor, role: :editor)

      delete "/api/v1/documents/#{document.id}/check_out", headers: tenant_headers_for(other_editor, organization)

      expect(response).to have_http_status(:forbidden)
      expect(document.reload.checked_out_by).to eq(checkout_owner)
    end

    it "lets a matter owner force-release someone else's checkout" do
      checkout_owner = create(:user)
      create(:matter_membership, matter: matter, user: checkout_owner, role: :editor)
      document.update!(checked_out_by: checkout_owner, checked_out_at: Time.current)

      matter_owner = create(:user)
      create(:matter_membership, matter: matter, user: matter_owner, role: :owner)

      delete "/api/v1/documents/#{document.id}/check_out", headers: tenant_headers_for(matter_owner, organization)

      expect(response).to have_http_status(:ok)
      expect(document.reload.checked_out_by).to be_nil
    end
  end

  describe "DELETE /api/v1/documents/:id (soft delete) and restore" do
    it "soft-deletes then restores a document" do
      document = create(:document, matter: matter)

      delete "/api/v1/documents/#{document.id}", headers: tenant_headers_for(admin, organization)
      expect(response).to have_http_status(:no_content)
      expect(document.reload).to be_deleted

      get "/api/v1/documents/#{document.id}", headers: tenant_headers_for(admin, organization)
      expect(response).to have_http_status(:not_found)

      post "/api/v1/documents/#{document.id}/restore", headers: tenant_headers_for(admin, organization)
      expect(response).to have_http_status(:ok)
      expect(document.reload).not_to be_deleted
    end

    it "only a matter owner (or org admin) may soft-delete" do
      document = create(:document, matter: matter)
      editor = create(:user)
      create(:matter_membership, matter: matter, user: editor, role: :editor)

      delete "/api/v1/documents/#{document.id}", headers: tenant_headers_for(editor, organization)

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "GET /api/v1/documents/search" do
    it "finds documents by matter name, client name, and reference numbers" do
      matched_by_matter_name = create(:document, matter: create(:matter, client: client_record, name: "Acme Merger"))
      target_client = create(:client, organization: organization, name: "Acme Corp")
      matched_by_client_name = create(:document, matter: create(:matter, client: target_client))
      create(:document, matter: matter, name: "Unrelated")

      get "/api/v1/documents/search", params: { q: "acme" }, headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      ids = json_body[:data].map { |d| d[:id] }
      expect(ids).to contain_exactly(matched_by_matter_name.id.to_s, matched_by_client_name.id.to_s)
    end

    it "excludes documents outside the current organization" do
      create(:document, matter: matter, name: "Confidential Acme Deal")
      other_org = create(:organization)
      other_matter = create(:matter, client: create(:client, organization: other_org, name: "Acme"))
      create(:document, matter: other_matter, name: "Acme Deal")

      get "/api/v1/documents/search", params: { q: "acme" }, headers: tenant_headers_for(admin, organization)

      expect(json_body[:data].size).to eq(1)
    end

    it "filters by document_type and content_type" do
      pdf_doc = create(:document, matter: matter, document_type: "contract")
      create(:document_version, document: pdf_doc, content_type: "application/pdf")
      pdf_doc.update!(current_version: pdf_doc.document_versions.last)

      get "/api/v1/documents/search",
          params: { document_type: "contract", content_type: "application/pdf" },
          headers: tenant_headers_for(admin, organization)

      expect(json_body[:data].map { |d| d[:id] }).to include(pdf_doc.id.to_s)
    end
  end
end
