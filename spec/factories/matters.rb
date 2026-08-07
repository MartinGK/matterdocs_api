FactoryBot.define do
  factory :matter do
    client
    sequence(:name) { |n| "Matter #{n}" }
    sequence(:reference_number) { |n| "M-#{n.to_s.rjust(4, '0')}" }
    status { :open }
    opened_at { Time.current }
  end
end
