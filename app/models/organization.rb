class Organization < ApplicationRecord
  has_many :memberships, dependent: :destroy
  has_many :users, through: :memberships
  has_many :clients, dependent: :restrict_with_error
  has_many :matters, dependent: :restrict_with_error

  validates :name, presence: true
  validates :slug, presence: true, uniqueness: true,
                    format: { with: /\A[a-z0-9]+(-[a-z0-9]+)*\z/,
                              message: "must contain only lowercase letters, numbers, and hyphens" }
end
