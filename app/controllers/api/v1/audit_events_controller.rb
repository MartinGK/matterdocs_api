module Api
  module V1
    class AuditEventsController < OrganizationScopedController
      before_action :set_matter, only: :matter_index
      before_action :set_document, only: :document_index

      skip_after_action :verify_authorized, only: %i[matter_index document_index]
      after_action :verify_policy_scoped, only: %i[matter_index document_index]

      def index
        authorize :audit_event

        render_events(policy_scope(AuditEvent))
      end

      def matter_index
        authorize @matter, :view_audit_events?

        render_events(AuditEvent.for_matter(@matter))
      end

      def document_index
        authorize @document.matter, :view_audit_events?

        render_events(AuditEvent.for_document(@document))
      end

      private

      def set_matter
        @matter = policy_scope(Matter).find(params[:id])
      end

      def set_document
        @document = policy_scope(Document.kept).find(params[:id])
      end

      def render_events(scope)
        scope = apply_filters(scope)
        pagy, records = pagy(scope.order(created_at: :desc))
        render_collection(records, serializer: AuditEventSerializer, meta: pagination_meta(pagy))
      end

      def apply_filters(scope)
        # NOTE: params[:action] is a reserved Rails routing key (it's
        # always the controller action name, e.g. "index") -- the
        # spec's `action` query filter has to be read from the query
        # string directly to avoid that collision.
        event_action = request.query_parameters["action"]

        scope = scope.where(actor_id: params[:actor_id]) if params[:actor_id].present?
        scope = scope.where(action: event_action) if event_action.present?
        scope = scope.where(auditable_type: params[:auditable_type]) if params[:auditable_type].present?
        scope = filter_by_date_range(scope)
        scope
      end

      def filter_by_date_range(scope)
        from = parse_date(params[:created_from])
        to = parse_date(params[:created_to])

        scope = scope.where(created_at: from..) if from
        scope = scope.where(created_at: ..to) if to
        scope
      end

      def parse_date(value)
        return nil if value.blank?

        Time.zone.parse(value)
      rescue ArgumentError
        nil
      end
    end
  end
end
