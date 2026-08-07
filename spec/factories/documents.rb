FactoryBot.define do
  factory :document do
    matter
    created_by factory: :user
    sequence(:name) { |n| "Document #{n}" }
    document_type { "contract" }
  end
end
