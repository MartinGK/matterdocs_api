# Resolves the active organization from the X-Organization-Id header and
# verifies the authenticated user actually belongs to it. Included only by
# controllers whose resources live under an organization (clients,
# matters, documents, ...) -- not by auth/health/me endpoints.
module OrganizationScoped
  extend ActiveSupport::Concern

  included do
    before_action :set_current_organization
  end

  private

  def set_current_organization
    organization_id = request.headers["X-Organization-Id"].presence
    if organization_id.blank?
      raise MatterDocs::Errors::OrganizationNotSelectedError, "The X-Organization-Id header is required"
    end

    membership = Current.user.memberships.find_by(organization_id: organization_id)
    unless membership
      raise MatterDocs::Errors::OrganizationMismatchError, "You do not belong to this organization"
    end

    Current.membership = membership
    Current.organization = membership.organization
  end
end
