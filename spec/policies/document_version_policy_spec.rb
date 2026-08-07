require "rails_helper"

RSpec.describe DocumentVersionPolicy do
  let(:organization) { create(:organization) }
  let(:matter) { create(:matter, client: create(:client, organization: organization)) }
  let(:document) { create(:document, matter: matter) }
  let(:version) { create(:document_version, document: document) }

  def set_current(user, org_role:)
    Current.organization = organization
    Current.membership = create(:membership, user: user, organization: organization, role: org_role)
  end

  it "permits viewers to view but not create versions" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :viewer)

    policy = described_class.new(user, version)
    expect(policy).to permit_action(:show)
    expect(policy).to forbid_action(:create)
  end

  it "permits editors to create versions" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :editor)

    policy = described_class.new(user, version)
    expect(policy).to permit_actions(%i[show create])
  end

  it "forbids non-members" do
    user = create(:user)
    set_current(user, org_role: :lawyer)

    policy = described_class.new(user, version)
    expect(policy).to forbid_actions(%i[show create])
  end
end
