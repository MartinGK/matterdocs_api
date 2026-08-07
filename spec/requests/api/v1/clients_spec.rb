require "rails_helper"

RSpec.describe "Clients API", type: :request do
  let(:organization) { create(:organization) }
  let(:other_organization) { create(:organization) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
  end

  describe "GET /api/v1/clients" do
    it "requires an organization header" do
      get "/api/v1/clients", headers: auth_headers_for(admin)

      expect(response).to have_http_status(:bad_request)
      expect(json_body[:error][:code]).to eq("organization_not_selected")
    end

    it "rejects a header for an organization the user does not belong to" do
      get "/api/v1/clients", headers: tenant_headers_for(admin, other_organization)

      expect(response).to have_http_status(:forbidden)
      expect(json_body[:error][:code]).to eq("organization_mismatch")
    end

    it "only lists clients from the current organization" do
      visible = create(:client, organization: organization, name: "Visible Co")
      create(:client, organization: other_organization, name: "Hidden Co")

      get "/api/v1/clients", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      ids = json_body[:data].map { |c| c[:id] }
      expect(ids).to contain_exactly(visible.id.to_s)
    end

    it "filters by name" do
      create(:client, organization: organization, name: "Acme Corp")
      create(:client, organization: organization, name: "Widget Inc")

      get "/api/v1/clients", params: { q: "acme" }, headers: tenant_headers_for(admin, organization)

      expect(json_body[:data].map { |c| c[:attributes][:name] }).to eq([ "Acme Corp" ])
    end

    it "filters by active status" do
      create(:client, organization: organization, active: true, name: "Active Co")
      create(:client, organization: organization, active: false, name: "Inactive Co")

      get "/api/v1/clients", params: { active: "false" }, headers: tenant_headers_for(admin, organization)

      expect(json_body[:data].map { |c| c[:attributes][:name] }).to eq([ "Inactive Co" ])
    end
  end

  describe "GET /api/v1/clients/:id" do
    it "returns not found for a client from another organization, without leaking its existence" do
      foreign_client = create(:client, organization: other_organization)

      get "/api/v1/clients/#{foreign_client.id}", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "POST /api/v1/clients" do
    it "creates a client" do
      post "/api/v1/clients",
           params: { client: { name: "New Co", reference_number: "C-100" } },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:created)
      expect(Client.last.organization).to eq(organization)
    end

    it "assistants cannot create clients" do
      assistant = create(:user)
      create(:membership, user: assistant, organization: organization, role: :assistant)

      post "/api/v1/clients",
           params: { client: { name: "New Co", reference_number: "C-100" } },
           headers: tenant_headers_for(assistant, organization)

      expect(response).to have_http_status(:forbidden)
    end

    it "rejects a duplicate reference_number within the organization" do
      create(:client, organization: organization, reference_number: "C-100")

      post "/api/v1/clients",
           params: { client: { name: "New Co", reference_number: "C-100" } },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe "PATCH /api/v1/clients/:id" do
    it "updates the client" do
      client_record = create(:client, organization: organization)

      patch "/api/v1/clients/#{client_record.id}",
            params: { client: { name: "Renamed Co" } },
            headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      expect(client_record.reload.name).to eq("Renamed Co")
    end
  end
end
