class User < ApplicationRecord
  has_secure_password

  normalizes :email, with: ->(email) { email.strip.downcase }

  has_many :memberships, dependent: :destroy
  has_many :organizations, through: :memberships
  has_many :matter_memberships, dependent: :destroy
  has_many :matters, through: :matter_memberships

  scope :active, -> { where(active: true) }

  validates :email, presence: true, uniqueness: true,
                     format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :first_name, presence: true
  validates :last_name, presence: true
  validates :password, length: { minimum: 8 }, allow_nil: true

  def full_name
    "#{first_name} #{last_name}"
  end
end
