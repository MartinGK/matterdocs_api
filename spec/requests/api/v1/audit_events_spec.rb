require "rails_helper"

RSpec.describe "Audit events API", type: :request do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:matter) { create(:matter, client: client_record) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
  end

  describe "GET /api/v1/audit_events" do
    it "lets an organization admin see the org-wide audit log" do
      create(:audit_event, organization: organization, action: "client.created")

      get "/api/v1/audit_events", headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      expect(json_body[:data]).not_to be_empty
    end

    it "forbids non-admins" do
      lawyer = create(:user)
      create(:membership, user: lawyer, organization: organization, role: :lawyer)

      get "/api/v1/audit_events", headers: tenant_headers_for(lawyer, organization)

      expect(response).to have_http_status(:forbidden)
    end

    it "filters by the action query parameter (not to be confused with the routing param)" do
      matching = create(:audit_event, organization: organization, action: "document.created")
      create(:audit_event, organization: organization, action: "document.deleted")

      get "/api/v1/audit_events", params: { action: "document.created" }, headers: tenant_headers_for(admin, organization)

      expect(json_body[:data].map { |e| e[:id] }).to contain_exactly(matching.id.to_s)
    end
  end

  describe "GET /api/v1/matters/:id/audit_events" do
    it "lets the matter owner view events scoped to that matter" do
      owner = create(:user)
      create(:matter_membership, matter: matter, user: owner, role: :owner)
      document = create(:document, matter: matter)
      matter_event = create(:audit_event, organization: organization, auditable: matter)
      document_event = create(:audit_event, organization: organization, auditable: document)
      create(:audit_event, organization: organization) # unrelated auditable

      get "/api/v1/matters/#{matter.id}/audit_events", headers: tenant_headers_for(owner, organization)

      expect(response).to have_http_status(:ok)
      ids = json_body[:data].map { |e| e[:id] }
      expect(ids).to contain_exactly(matter_event.id.to_s, document_event.id.to_s)
    end

    it "forbids an editor who is not the matter owner" do
      editor = create(:user)
      create(:matter_membership, matter: matter, user: editor, role: :editor)

      get "/api/v1/matters/#{matter.id}/audit_events", headers: tenant_headers_for(editor, organization)

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "GET /api/v1/documents/:id/audit_events" do
    it "lets the matter owner view events scoped to that document" do
      owner = create(:user)
      create(:matter_membership, matter: matter, user: owner, role: :owner)
      document = create(:document, matter: matter)
      document_event = create(:audit_event, organization: organization, auditable: document)

      get "/api/v1/documents/#{document.id}/audit_events", headers: tenant_headers_for(owner, organization)

      expect(response).to have_http_status(:ok)
      expect(json_body[:data].map { |e| e[:id] }).to contain_exactly(document_event.id.to_s)
    end
  end

  describe "audit event content for a real sensitive action" do
    it "captures actor, organization, action, target, timestamp, and request metadata" do
      client_record # create the org's client ahead of time

      post "/api/v1/clients",
           params: { client: { name: "New Co", reference_number: "C-999" } },
           headers: tenant_headers_for(admin, organization).merge("User-Agent" => "RSpec Test Agent")

      created_client_id = json_body[:data][:id]
      event = AuditEvent.find_by(action: "client.created", auditable_id: created_client_id, auditable_type: "Client")

      expect(event).to have_attributes(
        organization: organization,
        actor: admin,
        auditable_type: "Client",
        auditable_id: created_client_id.to_i
      )
      expect(event.created_at).to be_present
      expect(event.user_agent).to eq("RSpec Test Agent")
      expect(event.ip_address).to be_present
    end
  end
end
