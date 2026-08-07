class Matter < ApplicationRecord
  belongs_to :client
  belongs_to :organization
  has_many :matter_memberships, dependent: :destroy
  has_many :members, through: :matter_memberships, source: :user
  has_many :documents, dependent: :destroy

  enum :status, { open: 0, closed: 1, archived: 2 }

  before_validation :assign_organization_from_client, on: :create

  validates :name, presence: true
  validates :reference_number, presence: true, uniqueness: { scope: :organization_id }

  def membership_for(user)
    matter_memberships.find_by(user_id: user.id)
  end

  # Closed and archived matters cannot receive new documents or versions.
  def accepting_documents?
    open?
  end

  private

  def assign_organization_from_client
    self.organization_id ||= client&.organization_id
  end
end
