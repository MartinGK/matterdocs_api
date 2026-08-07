module Documents
  # Creates a Document and its first DocumentVersion together, since a
  # document with zero versions isn't a meaningful state in this domain.
  # No pessimistic lock is needed here (unlike CreateVersion): the Document
  # row doesn't exist yet, so there's nothing for a concurrent request to
  # race against.
  class Create
    def self.call(...)
      new(...).call
    end

    def initialize(matter:, actor:, name:, document_type:, file:, description: nil, version_notes: nil, request: nil)
      @matter = matter
      @actor = actor
      @name = name
      @document_type = document_type
      @file = file
      @description = description
      @version_notes = version_notes
      @request = request
    end

    def call
      raise MatterDocs::Errors::MatterNotOpenError, "The matter is not open" unless @matter.accepting_documents?

      inspected = Documents::InspectUpload.call(@file)
      document = nil
      version = nil

      ActiveRecord::Base.transaction do
        document = @matter.documents.create!(
          name: @name, description: @description, document_type: @document_type, created_by: @actor
        )

        version = build_version(document, inspected)
        document.update!(current_version: version)

        AuditEvents::Record.call(
          organization: @matter.organization, actor: @actor, action: "document.created",
          auditable: document, request: @request
        )
        AuditEvents::Record.call(
          organization: @matter.organization, actor: @actor, action: "document.version_created",
          auditable: version, request: @request
        )
      end

      DocumentVersions::ProcessFileJob.perform_later(version.id)
      document
    end

    private

    def build_version(document, inspected)
      version = document.document_versions.create!(
        version_number: 1,
        notes: @version_notes,
        created_by: @actor,
        checksum: inspected.checksum,
        file_size: inspected.byte_size,
        content_type: inspected.content_type
      )
      version.file.attach(io: @file, filename: @file.original_filename, content_type: inspected.content_type)
      version
    end
  end
end
