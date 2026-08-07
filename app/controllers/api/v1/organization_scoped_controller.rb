module Api
  module V1
    # Base for controllers whose resources live under an organization.
    # Verifying every action calls `authorize`/`policy_scope` (rather than
    # trusting each controller to remember) is what keeps authorization
    # from leaking out of the policy layer into ad-hoc controller checks.
    class OrganizationScopedController < BaseController
      include OrganizationScoped
      include Pundit::Authorization
      include Pagy::Backend

      after_action :verify_authorized, except: :index
      after_action :verify_policy_scoped, only: :index
    end
  end
end
