require "rails_helper"

RSpec.describe Membership, type: :model do
  subject { build(:membership) }

  it { is_expected.to belong_to(:user) }
  it { is_expected.to belong_to(:organization) }
  it { is_expected.to define_enum_for(:role).with_values(admin: 0, lawyer: 1, assistant: 2) }

  it "enforces one membership per user per organization" do
    organization = create(:organization)
    user = create(:user)
    create(:membership, user: user, organization: organization)

    duplicate = build(:membership, user: user, organization: organization)

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:user_id]).to be_present
  end

  it "enforces uniqueness at the database level" do
    organization = create(:organization)
    user = create(:user)
    create(:membership, user: user, organization: organization)

    duplicate = build(:membership, user: user, organization: organization)

    expect { duplicate.save!(validate: false) }.to raise_error(ActiveRecord::RecordNotUnique)
  end
end
