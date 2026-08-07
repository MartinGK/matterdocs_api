# Base for every policy. `user` is kept for Pundit's own conventions (and
# for Scope classes, which only receive `user`), but authorization here
# also depends on organization role and matter role, which policies read
# from `Current` -- see Current for why this is safe (request-scoped).
class ApplicationPolicy
  attr_reader :user, :record

  def initialize(user, record)
    @user = user
    @record = record
  end

  def index? = false
  def show? = false
  def create? = false
  def update? = false
  def destroy? = false

  class Scope
    attr_reader :user, :scope

    def initialize(user, scope)
      @user = user
      @scope = scope
    end

    def resolve
      raise NoMethodError, "You must define #resolve in #{self.class}"
    end
  end

  private

  MATTER_ROLE_RANK = %w[viewer editor owner].freeze

  def membership
    Current.membership
  end

  def organization_admin?
    membership&.admin?
  end

  # Org admins can always act on any matter. Everyone else needs their own
  # MatterMembership on that specific matter, ranked at or above min_role.
  def matter_role_at_least?(matter, min_role)
    return true if organization_admin?

    mm = matter.membership_for(user)
    return false unless mm

    MATTER_ROLE_RANK.index(mm.role) >= MATTER_ROLE_RANK.index(min_role.to_s)
  end

  def matter_accessible?(matter)
    organization_admin? || matter.membership_for(user).present?
  end
end
