FactoryBot.define do
  factory :audit_event do
    organization
    actor factory: :user
    action { "user.logged_in" }
    auditable factory: :user
    metadata { {} }
  end
end
