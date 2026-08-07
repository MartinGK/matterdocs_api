require "rails_helper"

RSpec.describe Organization, type: :model do
  subject { build(:organization) }

  it { is_expected.to validate_presence_of(:name) }
  it { is_expected.to validate_presence_of(:slug) }
  it { is_expected.to validate_uniqueness_of(:slug) }

  it { is_expected.to have_many(:memberships).dependent(:destroy) }
  it { is_expected.to have_many(:users).through(:memberships) }

  it "rejects slugs with uppercase or invalid characters" do
    organization = build(:organization, slug: "Not Valid!")
    expect(organization).not_to be_valid
    expect(organization.errors[:slug]).to be_present
  end

  it "accepts lowercase hyphenated slugs" do
    organization = build(:organization, slug: "acme-legal")
    expect(organization).to be_valid
  end
end
