module Api
  module V1
    class ClientsController < OrganizationScopedController
      def index
        clients = policy_scope(Client).order(:name)
        clients = filter_by_name(clients)
        clients = filter_by_active(clients)

        pagy, records = pagy(clients)
        render_collection(records, serializer: ClientSerializer, meta: pagination_meta(pagy))
      end

      def show
        client = policy_scope(Client).find(params[:id])
        authorize client
        render_resource(client, serializer: ClientSerializer)
      end

      def create
        client = Current.organization.clients.new(client_params)
        authorize client

        client.save!
        AuditEvents::Record.call(
          organization: Current.organization,
          actor: Current.user,
          action: "client.created",
          auditable: client,
          request: request
        )
        render_resource(client, serializer: ClientSerializer, status: :created)
      end

      def update
        client = policy_scope(Client).find(params[:id])
        authorize client

        client.update!(client_params)
        render_resource(client, serializer: ClientSerializer)
      end

      private

      def filter_by_name(scope)
        return scope if params[:q].blank?

        scope.where("clients.name ILIKE :q", q: "%#{Client.sanitize_sql_like(params[:q])}%")
      end

      def filter_by_active(scope)
        return scope if params[:active].blank?

        scope.where(active: ActiveModel::Type::Boolean.new.cast(params[:active]))
      end

      def client_params
        params.require(:client).permit(:name, :reference_number, :active)
      end
    end
  end
end
