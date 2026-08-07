module Api
  module V1
    class DocumentVersionsController < OrganizationScopedController
      before_action :set_document, only: %i[index create]
      before_action :set_version, only: %i[show download]

      def index
        authorize @document, :show?

        versions = @document.document_versions.order(version_number: :desc)
        render_collection(versions, serializer: DocumentVersionSerializer)
      end

      def create
        authorize @document.document_versions.new(document: @document)

        version = Documents::CreateVersion.call(
          document: @document,
          actor: Current.user,
          file: create_params.fetch(:file) { raise ActionController::ParameterMissing, :file },
          notes: create_params[:notes],
          request: request
        )
        render_resource(version, serializer: DocumentVersionSerializer, status: :created)
      end

      def show
        authorize @version
        render_resource(@version, serializer: DocumentVersionSerializer)
      end

      # Streams the file through our own controller (rather than
      # redirecting to a signed Active Storage URL) so every byte of the
      # transfer stays behind the authorization check above -- there's no
      # separate URL whose expiry becomes the only remaining guard.
      def download
        authorize @version, :show?

        AuditEvents::Record.call(
          organization: @version.document.matter.organization,
          actor: Current.user,
          action: "document.downloaded",
          auditable: @version,
          request: request
        )

        send_data @version.file.download,
                  filename: @version.file.filename.to_s,
                  type: @version.content_type,
                  disposition: "attachment"
      end

      private

      def set_document
        @document = policy_scope(Document).find(params[:document_id])
      end

      def set_version
        @version = DocumentVersion.where(document: policy_scope(Document)).find(params[:id])
      end

      def create_params
        params.permit(:file, :notes)
      end
    end
  end
end
