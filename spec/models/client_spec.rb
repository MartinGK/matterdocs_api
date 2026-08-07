require "rails_helper"

RSpec.describe Client, type: :model do
  subject { build(:client) }

  it { is_expected.to belong_to(:organization) }
  it { is_expected.to have_many(:matters) }
  it { is_expected.to validate_presence_of(:name) }
  it { is_expected.to validate_presence_of(:reference_number) }

  it "enforces reference_number uniqueness within the organization" do
    organization = create(:organization)
    create(:client, organization: organization, reference_number: "C-0001")

    duplicate = build(:client, organization: organization, reference_number: "C-0001")

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:reference_number]).to be_present
  end

  it "allows the same reference_number in a different organization" do
    create(:client, reference_number: "C-0001")

    other_org_client = build(:client, reference_number: "C-0001")

    expect(other_org_client).to be_valid
  end

  describe ".active" do
    it "excludes inactive clients" do
      active_client = create(:client, active: true)
      create(:client, active: false)

      expect(described_class.active).to contain_exactly(active_client)
    end
  end
end
