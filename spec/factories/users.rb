FactoryBot.define do
  factory :user do
    sequence(:email) { |n| "user#{n}@example.com" }
    password { "secretpass123" }
    first_name { Faker::Name.first_name }
    last_name { Faker::Name.last_name }
    active { true }
  end
end
