require "rails_helper"

RSpec.describe MatterMembership, type: :model do
  it { is_expected.to belong_to(:matter) }
  it { is_expected.to belong_to(:user) }
  it { is_expected.to define_enum_for(:role).with_values(viewer: 0, editor: 1, owner: 2) }

  it "enforces one membership per user per matter" do
    matter = create(:matter)
    user = create(:user)
    create(:matter_membership, matter: matter, user: user)

    duplicate = build(:matter_membership, matter: matter, user: user)

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:user_id]).to be_present
  end

  it "rejects a user who does not belong to the matter's organization" do
    matter = create(:matter)
    outsider = create(:user) # not a member of matter.organization

    # Built directly (not via the factory) since the factory's after(:build)
    # hook exists specifically to make this combination valid by default.
    membership = described_class.new(matter: matter, user: outsider, role: :viewer)

    expect(membership).not_to be_valid
    expect(membership.errors[:user]).to be_present
  end
end
