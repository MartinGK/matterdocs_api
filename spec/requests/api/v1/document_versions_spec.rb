require "rails_helper"

RSpec.describe "Document versions API", type: :request do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:matter) { create(:matter, client: client_record, status: :open) }
  let(:document) { create(:document, matter: matter) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
    create(:document_version, document: document, version_number: 1)
    document.update!(current_version: document.document_versions.first)
  end

  describe "POST /api/v1/documents/:document_id/versions" do
    it "creates a new version" do
      post "/api/v1/documents/#{document.id}/versions",
           params: { file: fixture_upload("sample.pdf", content_type: "application/pdf"), notes: "v2" },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:created)
      expect(json_body[:data][:attributes][:version_number]).to eq(2)
    end

    it "a viewer cannot create a version" do
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)

      post "/api/v1/documents/#{document.id}/versions",
           params: { file: fixture_upload("sample.pdf", content_type: "application/pdf") },
           headers: tenant_headers_for(viewer, organization)

      expect(response).to have_http_status(:forbidden)
    end

    it "an editor can create a version" do
      editor = create(:user)
      create(:matter_membership, matter: matter, user: editor, role: :editor)

      post "/api/v1/documents/#{document.id}/versions",
           params: { file: fixture_upload("sample.pdf", content_type: "application/pdf") },
           headers: tenant_headers_for(editor, organization)

      expect(response).to have_http_status(:created)
    end

    it "rejects a non-checkout-owner while the document is checked out" do
      checkout_owner = create(:user)
      create(:matter_membership, matter: matter, user: checkout_owner, role: :editor)
      document.update!(checked_out_by: checkout_owner, checked_out_at: Time.current)

      post "/api/v1/documents/#{document.id}/versions",
           params: { file: fixture_upload("sample.pdf", content_type: "application/pdf") },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:forbidden)
      expect(json_body[:error][:code]).to eq("not_checkout_owner")
    end
  end

  describe "GET /api/v1/document_versions/:id/download" do
    it "streams the file and records a document.downloaded audit event" do
      version = document.current_version

      expect {
        get "/api/v1/document_versions/#{version.id}/download", headers: tenant_headers_for(admin, organization)
      }.to change(AuditEvent, :count).by(1)

      expect(response).to have_http_status(:ok)
      expect(response.body).to eq("hello world") # content attached by the :document_version factory
      expect(AuditEvent.last.action).to eq("document.downloaded")
    end

    it "returns not found for a version in another organization" do
      other_org = create(:organization)
      other_matter = create(:matter, client: create(:client, organization: other_org))
      other_document = create(:document, matter: other_matter)
      other_version = create(:document_version, document: other_document)

      get "/api/v1/document_versions/#{other_version.id}/download", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:not_found)
    end

    it "a viewer can download" do
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)

      get "/api/v1/document_versions/#{document.current_version.id}/download",
          headers: tenant_headers_for(viewer, organization)

      expect(response).to have_http_status(:ok)
    end
  end
end
