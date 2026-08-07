require "rails_helper"

RSpec.describe "GET /api/v1/me", type: :request do
  let(:user) { create(:user) }

  it "returns the current user's profile and organizations" do
    organization = create(:organization)
    create(:membership, user: user, organization: organization, role: :admin)

    get "/api/v1/me", headers: auth_headers_for(user)

    expect(response).to have_http_status(:ok)
    expect(json_body[:data][:attributes][:email]).to eq(user.email)
    expect(json_body[:meta][:organizations]).to contain_exactly(
      hash_including(id: organization.id.to_s, role: "admin")
    )
  end

  it "returns 401 without a token" do
    get "/api/v1/me"

    expect(response).to have_http_status(:unauthorized)
  end

  it "returns 401 for an invalid token" do
    get "/api/v1/me", headers: { "Authorization" => "Bearer not-a-real-token" }

    expect(response).to have_http_status(:unauthorized)
  end

  it "returns 401 for a deactivated user's still-valid token" do
    headers = auth_headers_for(user)
    user.update!(active: false)

    get "/api/v1/me", headers: headers

    expect(response).to have_http_status(:unauthorized)
  end
end
