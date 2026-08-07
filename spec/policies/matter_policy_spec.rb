require "rails_helper"

RSpec.describe MatterPolicy do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }
  let(:matter) { create(:matter, client: client_record) }

  def set_current(user, org_role:)
    Current.organization = organization
    Current.membership = create(:membership, user: user, organization: organization, role: org_role)
  end

  it "permits organization admins regardless of matter membership" do
    user = create(:user)
    set_current(user, org_role: :admin)

    expect(described_class.new(user, matter)).to permit_actions(%i[show update close archive view_audit_events])
  end

  it "permits matter owners to update, close, archive, and view audit events" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :owner)

    expect(described_class.new(user, matter)).to permit_actions(%i[show update close archive view_audit_events])
  end

  it "forbids editors from viewing audit events" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :editor)

    expect(described_class.new(user, matter)).to forbid_action(:view_audit_events)
  end

  it "lets editors and viewers see the matter but not manage it" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :editor)

    policy = described_class.new(user, matter)
    expect(policy).to permit_action(:show)
    expect(policy).to forbid_actions(%i[update close archive])
  end

  it "forbids users who are not matter members" do
    user = create(:user)
    set_current(user, org_role: :lawyer)

    expect(described_class.new(user, matter)).to forbid_action(:show)
  end

  describe "Scope" do
    it "returns every organization matter for admins" do
      other_matter = create(:matter, client: create(:client, organization: organization))
      user = create(:user)
      set_current(user, org_role: :admin)

      resolved = described_class::Scope.new(user, Matter.all).resolve

      expect(resolved).to contain_exactly(matter, other_matter)
    end

    it "returns only matters the user is staffed on for non-admins" do
      other_matter = create(:matter, client: create(:client, organization: organization))
      user = create(:user)
      set_current(user, org_role: :lawyer)
      create(:matter_membership, matter: matter, user: user, role: :viewer)

      resolved = described_class::Scope.new(user, Matter.all).resolve

      expect(resolved).to contain_exactly(matter)
      expect(resolved).not_to include(other_matter)
    end
  end
end
