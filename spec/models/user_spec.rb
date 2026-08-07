require "rails_helper"

RSpec.describe User, type: :model do
  describe "validations" do
    subject { build(:user) }

    it { is_expected.to validate_presence_of(:email) }
    it { is_expected.to validate_presence_of(:first_name) }
    it { is_expected.to validate_presence_of(:last_name) }
    it { is_expected.to validate_uniqueness_of(:email).case_insensitive }
    it { is_expected.to have_secure_password }

    it "rejects passwords shorter than 8 characters" do
      user = build(:user, password: "short")
      expect(user).not_to be_valid
      expect(user.errors[:password]).to be_present
    end
  end

  describe "email normalization" do
    it "strips whitespace and downcases on save" do
      user = create(:user, email: "  Mixed.Case@Example.com  ")
      expect(user.email).to eq("mixed.case@example.com")
    end
  end

  describe "associations" do
    it { is_expected.to have_many(:memberships).dependent(:destroy) }
    it { is_expected.to have_many(:organizations).through(:memberships) }
  end

  describe ".active" do
    it "excludes inactive users" do
      active_user = create(:user, active: true)
      create(:user, active: false)

      expect(described_class.active).to contain_exactly(active_user)
    end
  end
end
