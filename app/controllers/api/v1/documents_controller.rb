module Api
  module V1
    class DocumentsController < OrganizationScopedController
      SORTABLE_COLUMNS = %w[created_at name].freeze

      before_action :set_matter, only: %i[index create]
      before_action :set_document, only: %i[show update destroy check_out check_in]
      before_action :set_discarded_document, only: %i[restore]

      # search is scope-based (like index): every visible document is
      # already filtered down by policy_scope, there's no single record to
      # run `authorize` against.
      skip_after_action :verify_authorized, only: :search
      after_action :verify_policy_scoped, only: :search

      def index
        authorize @matter, :show?

        documents = @matter.documents.kept.includes(:current_version, :created_by).order(created_at: :desc)
        pagy, records = pagy(documents)
        render_collection(records, serializer: DocumentSerializer, meta: pagination_meta(pagy))
      end

      def create
        authorize @matter.documents.new

        document = Documents::Create.call(
          matter: @matter,
          actor: Current.user,
          name: create_params[:name],
          description: create_params[:description],
          document_type: create_params[:document_type],
          file: create_params.fetch(:file) { raise ActionController::ParameterMissing, :file },
          version_notes: create_params[:version_notes],
          request: request
        )
        render_resource(document, serializer: DocumentSerializer, status: :created)
      end

      def show
        authorize @document
        render_resource(@document, serializer: DocumentSerializer)
      end

      def update
        authorize @document

        @document.update!(update_params)
        render_resource(@document, serializer: DocumentSerializer)
      end

      def destroy
        authorize @document

        Documents::SoftDelete.call(document: @document, actor: Current.user, request: request)
        head :no_content
      end

      def restore
        authorize @document

        Documents::Restore.call(document: @document, actor: Current.user, request: request)
        render_resource(@document, serializer: DocumentSerializer)
      end

      def check_out
        authorize @document

        document = Documents::CheckOut.call(document: @document, actor: Current.user, request: request)
        render_resource(document, serializer: DocumentSerializer)
      end

      def check_in
        authorize @document

        document = Documents::CheckIn.call(document: @document, actor: Current.user, request: request)
        render_resource(document, serializer: DocumentSerializer)
      end

      def search
        documents = policy_scope(Document.kept)
                    .joins(matter: :client)
                    .includes(:current_version, :created_by)

        documents = apply_search_filters(documents)
        documents = apply_sort(documents)

        pagy, records = pagy(documents)
        render_collection(records, serializer: DocumentSerializer, meta: pagination_meta(pagy))
      end

      private

      def set_matter
        @matter = policy_scope(Matter).find(params[:matter_id])
      end

      def set_document
        @document = policy_scope(Document.kept).find(params[:id])
      end

      def set_discarded_document
        @document = policy_scope(Document.discarded).find(params[:id])
      end

      def create_params
        params.permit(:name, :description, :document_type, :file, :version_notes)
      end

      def update_params
        params.require(:document).permit(:name, :description, :document_type)
      end

      def apply_search_filters(scope)
        scope = filter_by_text(scope)
        scope = scope.where(matters: { client_id: params[:client_id] }) if params[:client_id].present?
        scope = scope.where(matter_id: params[:matter_id]) if params[:matter_id].present?
        scope = scope.where(document_type: params[:document_type]) if params[:document_type].present?
        scope = scope.where(created_by_id: params[:created_by_id]) if params[:created_by_id].present?
        scope = filter_by_content_type(scope)
        scope = filter_by_date_range(scope)
        scope
      end

      def filter_by_text(scope)
        return scope if params[:q].blank?

        term = "%#{Document.sanitize_sql_like(params[:q])}%"
        scope.where(
          "documents.name ILIKE :term OR documents.description ILIKE :term OR " \
          "matters.name ILIKE :term OR matters.reference_number ILIKE :term OR " \
          "clients.name ILIKE :term OR clients.reference_number ILIKE :term",
          term: term
        )
      end

      def filter_by_content_type(scope)
        return scope if params[:content_type].blank?

        scope.joins(:current_version).where(document_versions: { content_type: params[:content_type] })
      end

      def filter_by_date_range(scope)
        from = parse_date(params[:created_from])
        to = parse_date(params[:created_to])

        scope = scope.where(documents: { created_at: from.. }) if from
        scope = scope.where(documents: { created_at: ..to }) if to
        scope
      end

      def parse_date(value)
        return nil if value.blank?

        Time.zone.parse(value)
      rescue ArgumentError
        nil
      end

      def apply_sort(scope)
        column = params[:sort].to_s.delete_prefix("-")
        direction = params[:sort].to_s.start_with?("-") ? :desc : :asc
        return scope.order(created_at: :desc) unless SORTABLE_COLUMNS.include?(column)

        scope.order(column => direction)
      end
    end
  end
end
