require "rails_helper"

RSpec.describe "Matters API", type: :request do
  let(:organization) { create(:organization) }
  let(:other_organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
  end

  describe "POST /api/v1/matters" do
    it "creates the matter and makes the creator its owner" do
      post "/api/v1/matters",
           params: { matter: { client_id: client_record.id, name: "New Matter", reference_number: "M-100" } },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:created)
      matter = Matter.last
      expect(matter.membership_for(admin)).to be_owner
    end

    it "rejects a client from another organization" do
      foreign_client = create(:client, organization: other_organization)

      post "/api/v1/matters",
           params: { matter: { client_id: foreign_client.id, name: "New Matter", reference_number: "M-100" } },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /api/v1/matters/:id" do
    it "allows a matter member to view it" do
      matter = create(:matter, client: client_record)
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)

      get "/api/v1/matters/#{matter.id}", headers: tenant_headers_for(viewer, organization)

      expect(response).to have_http_status(:ok)
    end

    it "returns not found for a user who is not a matter member (non-admin)" do
      matter = create(:matter, client: client_record)
      lawyer = create(:user)
      create(:membership, user: lawyer, organization: organization, role: :lawyer)

      get "/api/v1/matters/#{matter.id}", headers: tenant_headers_for(lawyer, organization)

      expect(response).to have_http_status(:not_found)
    end

    it "allows organization admins to view any matter" do
      matter = create(:matter, client: client_record)

      get "/api/v1/matters/#{matter.id}", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
    end

    it "returns not found for a matter belonging to another organization" do
      foreign_matter = create(:matter, client: create(:client, organization: other_organization))

      get "/api/v1/matters/#{foreign_matter.id}", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /api/v1/matters filters" do
    it "filters by status" do
      create(:matter, client: client_record, status: :open, reference_number: "M-1")
      create(:matter, client: client_record, status: :closed, reference_number: "M-2")

      get "/api/v1/matters", params: { status: "closed" }, headers: tenant_headers_for(admin, organization)

      expect(json_body[:data].size).to eq(1)
      expect(json_body[:data].first[:attributes][:status]).to eq("closed")
    end

    it "filters by member_id" do
      matter_a = create(:matter, client: client_record, reference_number: "M-1")
      matter_b = create(:matter, client: client_record, reference_number: "M-2")
      staffed_user = create(:user)
      create(:matter_membership, matter: matter_a, user: staffed_user)

      get "/api/v1/matters", params: { member_id: staffed_user.id }, headers: tenant_headers_for(admin, organization)

      ids = json_body[:data].map { |m| m[:id] }
      expect(ids).to contain_exactly(matter_a.id.to_s)
      expect(ids).not_to include(matter_b.id.to_s)
    end
  end

  describe "POST /api/v1/matters/:id/close and /archive" do
    it "lets the matter owner close the matter" do
      matter = create(:matter, client: client_record, status: :open)
      owner = create(:user)
      create(:matter_membership, matter: matter, user: owner, role: :owner)

      post "/api/v1/matters/#{matter.id}/close", headers: tenant_headers_for(owner, organization)

      expect(response).to have_http_status(:ok)
      expect(matter.reload).to be_closed
    end

    it "forbids an editor from closing the matter" do
      matter = create(:matter, client: client_record, status: :open)
      editor = create(:user)
      create(:matter_membership, matter: matter, user: editor, role: :editor)

      post "/api/v1/matters/#{matter.id}/close", headers: tenant_headers_for(editor, organization)

      expect(response).to have_http_status(:forbidden)
    end

    it "lets an organization admin archive the matter" do
      matter = create(:matter, client: client_record, status: :open)

      post "/api/v1/matters/#{matter.id}/archive", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      expect(matter.reload).to be_archived
    end
  end
end
