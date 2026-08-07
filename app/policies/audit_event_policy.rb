# Only used for the organization-wide GET /api/v1/audit_events endpoint.
# The matter- and document-scoped endpoints reuse MatterPolicy#view_audit_events?
# instead, since "may see this matter's events" is really a matter-access
# question, not a generic audit-event question.
class AuditEventPolicy < ApplicationPolicy
  def index? = organization_admin?

  class Scope < ApplicationPolicy::Scope
    def resolve
      scope.where(organization: Current.organization)
    end
  end
end
