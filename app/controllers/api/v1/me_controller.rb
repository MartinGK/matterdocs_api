module Api
  module V1
    class MeController < BaseController
      def show
        render_resource(Current.user, serializer: UserSerializer, meta: { organizations: organizations_payload })
      end

      private

      def organizations_payload
        Current.user.memberships.includes(:organization).map do |membership|
          {
            id: membership.organization_id.to_s,
            name: membership.organization.name,
            slug: membership.organization.slug,
            role: membership.role
          }
        end
      end
    end
  end
end
