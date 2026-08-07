class Document < ApplicationRecord
  belongs_to :matter
  belongs_to :created_by, class_name: "User"
  belongs_to :current_version, class_name: "DocumentVersion", optional: true
  belongs_to :checked_out_by, class_name: "User", optional: true

  has_many :document_versions, dependent: :destroy

  validates :name, presence: true
  validates :document_type, presence: true

  # Soft deletion is exposed only through explicit scopes -- never a
  # default_scope, which would silently hide records from console/admin
  # use and is notoriously hard to reason about with joins/counts.
  scope :kept, -> { where(deleted_at: nil) }
  scope :discarded, -> { where.not(deleted_at: nil) }

  def deleted?
    deleted_at.present?
  end

  def checked_out?
    checked_out_by_id.present?
  end
end
