FactoryBot.define do
  factory :client do
    organization
    sequence(:name) { |n| "#{Faker::Company.name} #{n}" }
    sequence(:reference_number) { |n| "C-#{n.to_s.rjust(4, '0')}" }
    active { true }
  end
end
