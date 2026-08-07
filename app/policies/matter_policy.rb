# Matter access is the core of the authorization model: org admins can see
# and manage every matter in the organization; everyone else must have an
# explicit MatterMembership. Non-members must get a 404 (via policy_scope),
# not a 403, so a matter's existence is never revealed to non-members.
class MatterPolicy < ApplicationPolicy
  def show? = matter_accessible?(record)
  def create? = membership.present? && !membership.assistant?
  def update? = matter_role_at_least?(record, :owner)
  def close? = update?
  def archive? = update?
  # Same role requirement as update? (owner or org admin), named for what
  # it actually gates: "Only organization admins and matter owners may
  # access audit events."
  def view_audit_events? = matter_role_at_least?(record, :owner)

  class Scope < ApplicationPolicy::Scope
    def resolve
      base = scope.where(organization: Current.organization)
      return base if Current.membership&.admin?

      base.joins(:matter_memberships)
          .where(matter_memberships: { user_id: user.id })
          .distinct
    end
  end
end
