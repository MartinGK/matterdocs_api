module Api
  module V1
    module Auth
      class SessionsController < BaseController
        skip_before_action :authenticate_user!

        def create
          user = ::Authentication::AuthenticateUser.call(email: params[:email], password: params[:password])

          unless user
            return render_error(
              code: "invalid_credentials",
              message: "Email or password is incorrect",
              status: :unauthorized
            )
          end

          record_login_audit_events(user)
          token = ::Authentication::JsonWebToken.encode(user_id: user.id)
          render_resource(user, serializer: UserSerializer, meta: { access_token: token })
        end

        private

        # A login isn't tied to one organization (a user may belong to
        # several), and AuditEvent.organization_id is required, so we log
        # one event per organization the user can access.
        def record_login_audit_events(user)
          user.memberships.includes(:organization).find_each do |membership|
            AuditEvents::Record.call(
              organization: membership.organization,
              actor: user,
              action: "user.logged_in",
              auditable: user,
              request: request
            )
          end
        end
      end
    end
  end
end
