class DocumentPolicy < ApplicationPolicy
  def show? = matter_accessible?(record.matter)
  def create? = matter_role_at_least?(record.matter, :editor)
  def update? = matter_role_at_least?(record.matter, :editor)
  def check_out? = matter_role_at_least?(record.matter, :editor)
  def check_in? = matter_role_at_least?(record.matter, :editor)
  # Soft-delete/restore are Owner-only per the spec's matter role table.
  def destroy? = matter_role_at_least?(record.matter, :owner)
  def restore? = matter_role_at_least?(record.matter, :owner)

  # Deliberately does NOT filter by deleted_at -- callers pass Document.kept
  # or Document.discarded as the base scope (see DocumentsController), so
  # this only ever narrows by organization/matter accessibility.
  class Scope < ApplicationPolicy::Scope
    def resolve
      accessible_matter_ids = MatterPolicy::Scope.new(user, Matter).resolve.select(:id)
      scope.where(matter_id: accessible_matter_ids)
    end
  end
end
