class Client < ApplicationRecord
  belongs_to :organization
  has_many :matters, dependent: :restrict_with_error

  scope :active, -> { where(active: true) }

  validates :name, presence: true
  validates :reference_number, presence: true, uniqueness: { scope: :organization_id }
end
