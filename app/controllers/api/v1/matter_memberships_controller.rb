module Api
  module V1
    class MatterMembershipsController < OrganizationScopedController
      before_action :set_matter

      def index
        authorize @matter, :show?
        memberships = @matter.matter_memberships.includes(:user).order(:created_at)
        render_collection(memberships, serializer: MatterMembershipSerializer)
      end

      def create
        role = permitted_role!
        target_user = User.find(params[:user_id])
        authorize @matter.matter_memberships.new(user: target_user, role: role)

        membership = Matters::AddMember.call(
          matter: @matter, user: target_user, role: role, actor: Current.user, request: request
        )
        render_resource(membership, serializer: MatterMembershipSerializer, status: :created)
      end

      def update
        role = permitted_role!
        membership = @matter.matter_memberships.find(params[:id])
        authorize membership

        membership.update!(role: role)
        AuditEvents::Record.call(
          organization: Current.organization,
          actor: Current.user,
          action: "matter.updated",
          auditable: @matter,
          metadata: { change: "member_role_changed", user_id: membership.user_id, role: role },
          request: request
        )
        render_resource(membership, serializer: MatterMembershipSerializer)
      end

      def destroy
        membership = @matter.matter_memberships.find(params[:id])
        authorize membership

        removed_user_id = membership.user_id
        membership.destroy!
        AuditEvents::Record.call(
          organization: Current.organization,
          actor: Current.user,
          action: "matter.member_removed",
          auditable: @matter,
          metadata: { user_id: removed_user_id },
          request: request
        )
        head :no_content
      end

      private

      def set_matter
        @matter = policy_scope(Matter).find(params[:matter_id])
      end

      def permitted_role!
        role = params[:role].to_s
        return role if MatterMembership.roles.key?(role)

        membership = @matter.matter_memberships.new
        membership.errors.add(:role, "is not included in the list")
        raise ActiveRecord::RecordInvalid, membership
      end
    end
  end
end
