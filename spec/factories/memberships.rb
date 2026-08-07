FactoryBot.define do
  factory :membership do
    user
    organization
    role { :lawyer }
  end
end
