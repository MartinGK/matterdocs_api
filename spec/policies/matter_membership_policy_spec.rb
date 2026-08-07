require "rails_helper"

RSpec.describe MatterMembershipPolicy do
  let(:organization) { create(:organization) }
  let(:matter) { create(:matter, client: create(:client, organization: organization)) }

  def set_current(user, org_role:)
    Current.organization = organization
    Current.membership = create(:membership, user: user, organization: organization, role: org_role)
  end

  it "permits organization admins to manage members" do
    user = create(:user)
    set_current(user, org_role: :admin)
    new_membership = matter.matter_memberships.new(user: create(:user), role: :viewer)

    expect(described_class.new(user, new_membership)).to permit_actions(%i[create update destroy])
  end

  it "permits matter owners to manage members" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :owner)
    new_membership = matter.matter_memberships.new(user: create(:user), role: :viewer)

    expect(described_class.new(user, new_membership)).to permit_actions(%i[create update destroy])
  end

  it "forbids editors and viewers from managing members" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :editor)
    new_membership = matter.matter_memberships.new(user: create(:user), role: :viewer)

    expect(described_class.new(user, new_membership)).to forbid_actions(%i[create update destroy])
  end
end
