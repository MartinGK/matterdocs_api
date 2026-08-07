require "rails_helper"

# Covers the contract Study Mode must hold, independent of any one lesson:
# opt-in on both axes (environment + header), never able to bypass
# authentication/authorization/tenant isolation, no secrets, and no change
# to the ordinary response shape when unused.
RSpec.describe "Study Mode", type: :request do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:admin) { create(:user) }

  before do
    create(:membership, user: admin, organization: organization, role: :admin)
  end

  def create_matter(headers:)
    post "/api/v1/matters",
         params: { matter: { client_id: client_record.id, name: "Matter", reference_number: "M-STUDY-#{SecureRandom.hex(3)}" } },
         headers: headers
  end

  around do |example|
    original = ENV["STUDY_MODE_ENABLED"]
    example.run
    ENV["STUDY_MODE_ENABLED"] = original
  end

  describe "environment gate" do
    it "is enabled in the test environment only once explicitly turned on" do
      ENV["STUDY_MODE_ENABLED"] = nil
      expect(StudyMode.enabled?).to be(false)

      ENV["STUDY_MODE_ENABLED"] = "true"
      expect(StudyMode.enabled?).to be(true)
    end
  end

  describe "study_trace inclusion" do
    it "is absent by default (no header, default test-env config)" do
      ENV["STUDY_MODE_ENABLED"] = nil

      create_matter(headers: tenant_headers_for(admin, organization))

      expect(response).to have_http_status(:created)
      expect(json_body).not_to have_key(:study_trace)
    end

    it "is absent when the environment allows it but the request doesn't ask for it" do
      ENV["STUDY_MODE_ENABLED"] = "true"

      create_matter(headers: tenant_headers_for(admin, organization))

      expect(json_body).not_to have_key(:study_trace)
    end

    it "is absent when the request asks for it but the environment disallows it" do
      ENV["STUDY_MODE_ENABLED"] = nil

      create_matter(headers: tenant_headers_for(admin, organization).merge("X-Study-Mode" => "true"))

      expect(json_body).not_to have_key(:study_trace)
    end

    it "is present only when both the environment and the request header opt in" do
      ENV["STUDY_MODE_ENABLED"] = "true"

      create_matter(headers: tenant_headers_for(admin, organization).merge("X-Study-Mode" => "true"))

      expect(response).to have_http_status(:created)
      expect(json_body[:study_trace][:lesson_action]).to eq("api/v1/matters#create")
      expect(json_body[:study_trace][:steps]).to be_an(Array)
      expect(json_body[:study_trace][:steps]).not_to be_empty
      expect(json_body[:study_trace][:steps].first).to include(:type, :label)
    end

    it "falls back to no trace for actions with no registered lesson, without erroring" do
      ENV["STUDY_MODE_ENABLED"] = "true"

      get "/api/v1/me", headers: tenant_headers_for(admin, organization).merge("X-Study-Mode" => "true")

      expect(response).to have_http_status(:ok)
      expect(json_body).not_to have_key(:study_trace)
    end

    it "never changes the shape of `data` itself" do
      ENV["STUDY_MODE_ENABLED"] = nil
      create_matter(headers: tenant_headers_for(admin, organization))
      without_trace = json_body[:data]

      ENV["STUDY_MODE_ENABLED"] = "true"
      create_matter(headers: tenant_headers_for(admin, organization).merge("X-Study-Mode" => "true"))
      with_trace = json_body[:data]

      expect(with_trace.keys).to eq(without_trace.keys)
    end
  end

  describe "trace content never leaks secrets or internals" do
    it "contains no absolute filesystem paths" do
      ENV["STUDY_MODE_ENABLED"] = "true"

      create_matter(headers: tenant_headers_for(admin, organization).merge("X-Study-Mode" => "true"))

      serialized = json_body[:study_trace].to_s
      expect(serialized).not_to include(Rails.root.to_s)
      expect(serialized).not_to include("/usr/")
      expect(serialized).not_to include(ENV.fetch("JWT_SECRET", "development-only-jwt-secret-change-me"))
    end
  end

  describe "Study Mode cannot bypass authentication, authorization, or tenant isolation" do
    it "still rejects requests with no token, even with Study Mode requested" do
      ENV["STUDY_MODE_ENABLED"] = "true"

      create_matter(headers: { "X-Organization-Id" => organization.id.to_s, "X-Study-Mode" => "true" })

      expect(response).to have_http_status(:unauthorized)
    end

    it "still enforces MatterPolicy#create? for an assistant, even with Study Mode requested" do
      ENV["STUDY_MODE_ENABLED"] = "true"
      assistant = create(:user)
      create(:membership, user: assistant, organization: organization, role: :assistant)

      create_matter(headers: tenant_headers_for(assistant, organization).merge("X-Study-Mode" => "true"))

      expect(response).to have_http_status(:forbidden)
    end

    it "still returns not_found (never another org's data) across tenants, even with Study Mode requested" do
      ENV["STUDY_MODE_ENABLED"] = "true"
      other_organization = create(:organization)
      other_client = create(:client, organization: other_organization)
      matter = create(:matter, client: other_client)
      create(:matter_membership, matter: matter, user: create(:user), role: :owner)

      get "/api/v1/matters/#{matter.id}",
          headers: tenant_headers_for(admin, organization).merge("X-Study-Mode" => "true")

      expect(response).to have_http_status(:not_found)
    end
  end
end
