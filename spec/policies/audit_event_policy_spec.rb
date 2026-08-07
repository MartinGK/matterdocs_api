require "rails_helper"

RSpec.describe AuditEventPolicy do
  let(:organization) { create(:organization) }

  def set_current(user, org_role:)
    Current.organization = organization
    Current.membership = create(:membership, user: user, organization: organization, role: org_role)
  end

  it "permits organization admins to view the org-wide audit log" do
    user = create(:user)
    set_current(user, org_role: :admin)

    expect(described_class.new(user, :audit_event)).to permit_action(:index)
  end

  it "forbids lawyers and assistants" do
    lawyer = create(:user)
    set_current(lawyer, org_role: :lawyer)
    expect(described_class.new(lawyer, :audit_event)).to forbid_action(:index)
  end

  describe "Scope" do
    it "scopes to the current organization" do
      create(:audit_event, organization: organization)
      create(:audit_event) # different organization

      user = create(:user)
      set_current(user, org_role: :admin)

      resolved = described_class::Scope.new(user, AuditEvent.all).resolve

      expect(resolved.count).to eq(1)
      expect(resolved.first.organization).to eq(organization)
    end
  end
end
