require "rails_helper"

RSpec.describe "Matter members API", type: :request do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:matter) { create(:matter, client: client_record) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
  end

  describe "GET /api/v1/matters/:matter_id/members" do
    it "lists members for a matter the user can view" do
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)

      get "/api/v1/matters/#{matter.id}/members", headers: tenant_headers_for(viewer, organization)

      expect(response).to have_http_status(:ok)
      expect(json_body[:data].size).to eq(1)
    end

    it "returns not found for a non-member" do
      outsider = create(:user)
      create(:membership, user: outsider, organization: organization, role: :lawyer)

      get "/api/v1/matters/#{matter.id}/members", headers: tenant_headers_for(outsider, organization)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "POST /api/v1/matters/:matter_id/members" do
    it "lets the matter owner add a member" do
      owner = create(:user)
      create(:matter_membership, matter: matter, user: owner, role: :owner)
      new_member = create(:user)
      create(:membership, user: new_member, organization: organization)

      post "/api/v1/matters/#{matter.id}/members",
           params: { user_id: new_member.id, role: "editor" },
           headers: tenant_headers_for(owner, organization)

      expect(response).to have_http_status(:created)
      expect(matter.membership_for(new_member)).to be_editor
    end

    it "forbids a viewer from adding members" do
      viewer = create(:user)
      create(:matter_membership, matter: matter, user: viewer, role: :viewer)
      new_member = create(:user)
      create(:membership, user: new_member, organization: organization)

      post "/api/v1/matters/#{matter.id}/members",
           params: { user_id: new_member.id, role: "editor" },
           headers: tenant_headers_for(viewer, organization)

      expect(response).to have_http_status(:forbidden)
    end

    it "rejects an invalid role" do
      new_member = create(:user)
      create(:membership, user: new_member, organization: organization)

      post "/api/v1/matters/#{matter.id}/members",
           params: { user_id: new_member.id, role: "superuser" },
           headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe "PATCH /api/v1/matters/:matter_id/members/:id" do
    it "lets an organization admin change a member's role" do
      target = create(:user)
      membership = create(:matter_membership, matter: matter, user: target, role: :viewer)

      patch "/api/v1/matters/#{matter.id}/members/#{membership.id}",
            params: { role: "editor" },
            headers: tenant_headers_for(admin, organization)

      expect(response).to have_http_status(:ok)
      expect(membership.reload).to be_editor
    end
  end

  describe "DELETE /api/v1/matters/:matter_id/members/:id" do
    it "lets the matter owner remove a member" do
      owner = create(:user)
      create(:matter_membership, matter: matter, user: owner, role: :owner)
      target = create(:user)
      membership = create(:matter_membership, matter: matter, user: target, role: :viewer)

      delete "/api/v1/matters/#{matter.id}/members/#{membership.id}",
             headers: tenant_headers_for(owner, organization)

      expect(response).to have_http_status(:no_content)
      expect(MatterMembership.exists?(membership.id)).to be(false)
    end

    it "forbids an editor from removing a member" do
      editor = create(:user)
      create(:matter_membership, matter: matter, user: editor, role: :editor)
      target = create(:user)
      membership = create(:matter_membership, matter: matter, user: target, role: :viewer)

      delete "/api/v1/matters/#{matter.id}/members/#{membership.id}",
             headers: tenant_headers_for(editor, organization)

      expect(response).to have_http_status(:forbidden)
    end
  end
end
