require "rails_helper"

RSpec.describe "POST /api/v1/auth/login", type: :request do
  let!(:user) { create(:user, email: "lawyer@example.com", password: "correct-password") }

  it "returns an access token for valid credentials" do
    post "/api/v1/auth/login", params: { email: "lawyer@example.com", password: "correct-password" }

    expect(response).to have_http_status(:ok)
    expect(json_body[:meta][:access_token]).to be_present
    expect(json_body[:data][:attributes][:email]).to eq("lawyer@example.com")
  end

  it "rejects an incorrect password with a generic message" do
    post "/api/v1/auth/login", params: { email: "lawyer@example.com", password: "wrong" }

    expect(response).to have_http_status(:unauthorized)
    expect(json_body[:error][:code]).to eq("invalid_credentials")
  end

  it "rejects an unknown email with the same generic message" do
    post "/api/v1/auth/login", params: { email: "nobody@example.com", password: "whatever" }

    expect(response).to have_http_status(:unauthorized)
    expect(json_body[:error][:code]).to eq("invalid_credentials")
  end

  it "records a user.logged_in audit event for every organization the user belongs to" do
    org_a = create(:organization)
    org_b = create(:organization)
    create(:membership, user: user, organization: org_a)
    create(:membership, user: user, organization: org_b)

    expect {
      post "/api/v1/auth/login", params: { email: "lawyer@example.com", password: "correct-password" }
    }.to change(AuditEvent, :count).by(2)

    actions = AuditEvent.where(actor: user).pluck(:action, :organization_id)
    expect(actions).to contain_exactly(
      [ "user.logged_in", org_a.id ],
      [ "user.logged_in", org_b.id ]
    )
  end

  it "does not record any audit event when the user belongs to no organization" do
    expect {
      post "/api/v1/auth/login", params: { email: "lawyer@example.com", password: "correct-password" }
    }.not_to change(AuditEvent, :count)
  end
end
