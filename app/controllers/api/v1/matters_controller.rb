module Api
  module V1
    class MattersController < OrganizationScopedController
      def index
        matters = policy_scope(Matter).includes(:client).order(created_at: :desc)
        matters = matters.where(client_id: params[:client_id]) if params[:client_id].present?
        matters = matters.where(status: params[:status]) if params[:status].present?
        matters = matters.where(reference_number: params[:reference_number]) if params[:reference_number].present?
        matters = filter_by_member(matters)

        pagy, records = pagy(matters)
        render_collection(records, serializer: MatterSerializer, meta: pagination_meta(pagy))
      end

      def show
        matter = policy_scope(Matter).find(params[:id])
        authorize matter
        render_resource(matter, serializer: MatterSerializer)
      end

      def create
        client = policy_scope(Client).find(matter_params[:client_id])
        authorize Matter.new(client: client)

        matter = Matters::Create.call(
          client: client,
          attributes: matter_params.except(:client_id),
          actor: Current.user,
          request: request
        )
        render_resource(matter, serializer: MatterSerializer, status: :created)
      end

      def update
        matter = policy_scope(Matter).find(params[:id])
        authorize matter

        matter.update!(update_params)
        AuditEvents::Record.call(
          organization: Current.organization,
          actor: Current.user,
          action: "matter.updated",
          auditable: matter,
          request: request
        )
        render_resource(matter, serializer: MatterSerializer)
      end

      def close
        matter = policy_scope(Matter).find(params[:id])
        authorize matter, :close?

        matter = Matters::Close.call(matter: matter, actor: Current.user, request: request)
        render_resource(matter, serializer: MatterSerializer)
      end

      def archive
        matter = policy_scope(Matter).find(params[:id])
        authorize matter, :archive?

        matter.update!(status: :archived, closed_at: matter.closed_at || Time.current)
        AuditEvents::Record.call(
          organization: Current.organization,
          actor: Current.user,
          action: "matter.updated",
          auditable: matter,
          metadata: { change: "archived" },
          request: request
        )
        render_resource(matter, serializer: MatterSerializer)
      end

      private

      def filter_by_member(scope)
        return scope if params[:member_id].blank?

        scope.joins(:matter_memberships)
             .where(matter_memberships: { user_id: params[:member_id] })
             .distinct
      end

      def matter_params
        params.require(:matter).permit(:client_id, :name, :description, :reference_number)
      end

      def update_params
        params.require(:matter).permit(:name, :description)
      end
    end
  end
end
