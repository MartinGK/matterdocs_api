require "rails_helper"

RSpec.describe Matter, type: :model do
  subject { build(:matter) }

  it { is_expected.to belong_to(:client) }
  it { is_expected.to belong_to(:organization) }
  it { is_expected.to have_many(:matter_memberships).dependent(:destroy) }
  it { is_expected.to validate_presence_of(:name) }
  it { is_expected.to define_enum_for(:status).with_values(open: 0, closed: 1, archived: 2) }

  it "inherits its organization from its client on create" do
    client = create(:client)
    matter = create(:matter, client: client)

    expect(matter.organization_id).to eq(client.organization_id)
  end

  it "enforces reference_number uniqueness within the organization, across clients" do
    organization = create(:organization)
    client_a = create(:client, organization: organization)
    client_b = create(:client, organization: organization)
    create(:matter, client: client_a, reference_number: "M-0001")

    duplicate = build(:matter, client: client_b, reference_number: "M-0001")

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:reference_number]).to be_present
  end

  describe "#accepting_documents?" do
    it "is true when open" do
      expect(build(:matter, status: :open)).to be_accepting_documents
    end

    it "is false when closed or archived" do
      expect(build(:matter, status: :closed)).not_to be_accepting_documents
      expect(build(:matter, status: :archived)).not_to be_accepting_documents
    end
  end

  describe "#membership_for" do
    it "returns the matching MatterMembership" do
      matter = create(:matter)
      membership = create(:matter_membership, matter: matter)

      expect(matter.membership_for(membership.user)).to eq(membership)
    end

    it "returns nil for a user with no membership" do
      matter = create(:matter)
      other_user = create(:user)

      expect(matter.membership_for(other_user)).to be_nil
    end
  end
end
