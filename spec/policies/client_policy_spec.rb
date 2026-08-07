require "rails_helper"

RSpec.describe ClientPolicy do
  let(:organization) { create(:organization) }
  let(:client_record) { create(:client, organization: organization) }

  def policy_for(role)
    user = create(:user)
    Current.organization = organization
    Current.membership = create(:membership, user: user, organization: organization, role: role)
    described_class.new(user, client_record)
  end

  it "permits admins to view and manage clients" do
    expect(policy_for(:admin)).to permit_actions(%i[index show create update])
  end

  it "permits lawyers to view and manage clients" do
    expect(policy_for(:lawyer)).to permit_actions(%i[index show create update])
  end

  it "lets assistants view but not create or update clients" do
    policy = policy_for(:assistant)

    expect(policy).to permit_actions(%i[index show])
    expect(policy).to forbid_actions(%i[create update])
  end

  describe "Scope" do
    it "only returns clients in the current organization" do
      create(:client) # different organization
      user = create(:user)
      Current.organization = organization
      Current.membership = create(:membership, user: user, organization: organization, role: :lawyer)

      resolved = described_class::Scope.new(user, Client.all).resolve

      expect(resolved).to contain_exactly(client_record)
    end
  end
end
