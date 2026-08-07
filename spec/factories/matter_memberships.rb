FactoryBot.define do
  factory :matter_membership do
    matter
    user
    role { :viewer }

    # A MatterMembership requires the user to already belong to the
    # matter's organization; wire that up automatically so the factory
    # works standalone, unless the caller already set it up.
    after(:build) do |matter_membership|
      organization = matter_membership.matter.organization
      user = matter_membership.user

      unless user.organizations.include?(organization)
        FactoryBot.create(:membership, user: user, organization: organization)
      end
    end
  end
end
