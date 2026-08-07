class MatterMembership < ApplicationRecord
  belongs_to :matter
  belongs_to :user

  enum :role, { viewer: 0, editor: 1, owner: 2 }

  validates :role, presence: true
  validates :user_id, uniqueness: { scope: :matter_id }
  validate :user_belongs_to_matters_organization

  private

  def user_belongs_to_matters_organization
    return if matter.blank? || user.blank?

    unless user.organizations.exists?(id: matter.organization_id)
      errors.add(:user, "must belong to the matter's organization")
    end
  end
end
