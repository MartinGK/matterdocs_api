class Membership < ApplicationRecord
  belongs_to :user
  belongs_to :organization

  enum :role, { admin: 0, lawyer: 1, assistant: 2 }

  validates :role, presence: true
  validates :user_id, uniqueness: { scope: :organization_id }
end
