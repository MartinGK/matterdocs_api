require "rails_helper"

RSpec.describe "POST /api/v1/auth/register", type: :request do
  let(:valid_params) do
    {
      user: {
        email: "new.lawyer@example.com",
        password: "supersecret1",
        password_confirmation: "supersecret1",
        first_name: "New",
        last_name: "Lawyer"
      }
    }
  end

  it "creates a user and returns an access token" do
    post "/api/v1/auth/register", params: valid_params

    expect(response).to have_http_status(:created)
    expect(json_body[:data][:attributes][:email]).to eq("new.lawyer@example.com")
    expect(json_body[:meta][:access_token]).to be_present
    expect(json_body[:data][:attributes]).not_to have_key(:password_digest)
  end

  it "rejects a duplicate email with a validation error" do
    create(:user, email: "new.lawyer@example.com")

    post "/api/v1/auth/register", params: valid_params

    expect(response).to have_http_status(:unprocessable_content)
    expect(json_body[:error][:code]).to eq("validation_error")
    expect(json_body[:error][:details][:email]).to be_present
  end

  it "rejects a mismatched password confirmation" do
    post "/api/v1/auth/register", params: valid_params.deep_merge(user: { password_confirmation: "different" })

    expect(response).to have_http_status(:unprocessable_content)
    expect(json_body[:error][:details][:password_confirmation]).to be_present
  end

  it "requires the user param" do
    post "/api/v1/auth/register", params: {}

    expect(response).to have_http_status(:bad_request)
    expect(json_body[:error][:code]).to eq("validation_error")
  end
end
