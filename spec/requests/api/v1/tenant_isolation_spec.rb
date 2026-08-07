require "rails_helper"

# Consolidated cross-cutting tenant isolation checks. Individual endpoint
# specs also cover pieces of this incidentally; this file exists so the
# guarantee itself -- "an org's data is invisible and unreachable from
# outside it, and probing with a real foreign ID never leaks its
# existence" -- is asserted explicitly and in one place.
RSpec.describe "Tenant isolation", type: :request do
  let(:org_a) { create(:organization) }
  let(:org_b) { create(:organization) }
  let(:user_a) { create(:user) }
  let(:user_b) { create(:user) }

  before do
    create(:membership, user: user_a, organization: org_a, role: :admin)
    create(:membership, user: user_b, organization: org_b, role: :admin)
  end

  it "rejects a user selecting an organization they do not belong to" do
    get "/api/v1/clients", headers: tenant_headers_for(user_a, org_b)

    expect(response).to have_http_status(:forbidden)
    expect(json_body[:error][:code]).to eq("organization_mismatch")
  end

  it "a user cannot list another organization's clients" do
    create(:client, organization: org_b, name: "Org B Client")

    get "/api/v1/clients", headers: tenant_headers_for(user_a, org_a)

    expect(json_body[:data]).to be_empty
  end

  it "a user cannot fetch another organization's client by guessing its ID" do
    foreign_client = create(:client, organization: org_b)

    get "/api/v1/clients/#{foreign_client.id}", headers: tenant_headers_for(user_a, org_a)

    expect(response).to have_http_status(:not_found)
  end

  it "a user cannot list another organization's matters" do
    foreign_client = create(:client, organization: org_b)
    create(:matter, client: foreign_client)

    get "/api/v1/matters", headers: tenant_headers_for(user_a, org_a)

    expect(json_body[:data]).to be_empty
  end

  it "a user cannot fetch another organization's matter by guessing its ID" do
    foreign_matter = create(:matter, client: create(:client, organization: org_b))

    get "/api/v1/matters/#{foreign_matter.id}", headers: tenant_headers_for(user_a, org_a)

    expect(response).to have_http_status(:not_found)
  end

  it "a user cannot fetch another organization's document by guessing its ID" do
    foreign_matter = create(:matter, client: create(:client, organization: org_b))
    foreign_document = create(:document, matter: foreign_matter)

    get "/api/v1/documents/#{foreign_document.id}", headers: tenant_headers_for(user_a, org_a)

    expect(response).to have_http_status(:not_found)
  end

  it "a user cannot download another organization's document version by guessing its ID" do
    foreign_matter = create(:matter, client: create(:client, organization: org_b))
    foreign_document = create(:document, matter: foreign_matter)
    foreign_version = create(:document_version, document: foreign_document)

    get "/api/v1/document_versions/#{foreign_version.id}/download", headers: tenant_headers_for(user_a, org_a)

    expect(response).to have_http_status(:not_found)
  end

  it "returns identical not-found responses whether a foreign ID exists or not, leaking nothing" do
    foreign_matter = create(:matter, client: create(:client, organization: org_b))

    get "/api/v1/matters/#{foreign_matter.id}", headers: tenant_headers_for(user_a, org_a)
    existing_id_response = json_body

    get "/api/v1/matters/999999", headers: tenant_headers_for(user_a, org_a)
    nonexistent_id_response = json_body

    expect(response).to have_http_status(:not_found)
    expect(existing_id_response).to eq(nonexistent_id_response)
  end

  it "an org admin in one organization has no special access in another" do
    other_org_client = create(:client, organization: org_b)

    patch "/api/v1/clients/#{other_org_client.id}",
          params: { client: { name: "Hijacked" } },
          headers: tenant_headers_for(user_a, org_a)

    expect(response).to have_http_status(:not_found)
    expect(other_org_client.reload.name).not_to eq("Hijacked")
  end
end
