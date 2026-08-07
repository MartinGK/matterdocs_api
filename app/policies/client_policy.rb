# Clients are firm-wide reference data: any active organization member can
# see them. Write access excludes assistants -- the spec leaves org-role
# permissions for clients undefined, so this project treats "assistant" as
# a reduced-write support role, consistent with how matter roles work.
class ClientPolicy < ApplicationPolicy
  def index? = true
  def show? = true
  def create? = membership.present? && !membership.assistant?
  def update? = membership.present? && !membership.assistant?

  class Scope < ApplicationPolicy::Scope
    def resolve
      scope.where(organization: Current.organization)
    end
  end
end
