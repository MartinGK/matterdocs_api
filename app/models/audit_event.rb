class AuditEvent < ApplicationRecord
  belongs_to :organization
  belongs_to :actor, class_name: "User", optional: true
  belongs_to :auditable, polymorphic: true

  validates :action, presence: true

  # Append-only audit trail: never editable or removable, even by mistake
  # from internal code (the public API never exposes update/destroy for it).
  before_update { raise ActiveRecord::ReadOnlyRecord }
  before_destroy { raise ActiveRecord::ReadOnlyRecord }

  # `auditable` is polymorphic across five different record types
  # (User, Client, Matter, MatterMembership, Document, DocumentVersion),
  # so "every event about this matter" isn't a single foreign key --
  # it's the matter itself, plus its memberships, plus its documents and
  # their versions. Built as bound-parameter subqueries (safe from SQL
  # injection) rather than N+1 Ruby-side filtering.
  def self.for_matter(matter)
    where(organization_id: matter.organization_id).where(
      "(auditable_type = 'Matter' AND auditable_id = :matter_id) OR " \
      "(auditable_type = 'MatterMembership' AND auditable_id IN (:membership_ids)) OR " \
      "(auditable_type = 'Document' AND auditable_id IN (:document_ids)) OR " \
      "(auditable_type = 'DocumentVersion' AND auditable_id IN (:version_ids))",
      matter_id: matter.id,
      membership_ids: matter.matter_memberships.select(:id),
      document_ids: matter.documents.select(:id),
      version_ids: DocumentVersion.where(document_id: matter.documents.select(:id)).select(:id)
    )
  end

  def self.for_document(document)
    where(organization_id: document.matter.organization_id).where(
      "(auditable_type = 'Document' AND auditable_id = :document_id) OR " \
      "(auditable_type = 'DocumentVersion' AND auditable_id IN (:version_ids))",
      document_id: document.id,
      version_ids: document.document_versions.select(:id)
    )
  end
end
