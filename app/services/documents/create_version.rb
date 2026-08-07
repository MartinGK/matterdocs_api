module Documents
  # Creates a new, immutable DocumentVersion for an existing Document.
  #
  # This is the concurrency-critical path in the whole app: two requests
  # can legitimately race to add "the next version" of the same document
  # (e.g. two tabs, or a retried request). Without protection, both could
  # read the same "current max version number" before either commits, then
  # both try to insert the same next number -- the unique index on
  # (document_id, version_number) would catch it, but only for one of the
  # two, leaving the other with a confusing constraint-violation error
  # instead of a clean, well-defined outcome; worse, both could also try
  # to set `document.current_version` from stale reads.
  #
  # The fix is a pessimistic lock (`SELECT ... FOR UPDATE`) on the parent
  # Document row for the duration of the transaction: the second
  # transaction blocks at `Document.lock.find` until the first commits (or
  # rolls back), so it always computes the next version number and reads
  # checkout state from up-to-date, post-commit data. Row locking (rather
  # than optimistic locking / retries) is the right tool here because
  # version creation also does non-idempotent work (attaching a file,
  # writing an audit event) that we don't want to redo on a retry.
  class CreateVersion
    def self.call(...)
      new(...).call
    end

    def initialize(document:, actor:, file:, notes: nil, request: nil)
      @document = document
      @actor = actor
      @file = file
      @notes = notes
      @request = request
    end

    def call
      inspected = Documents::InspectUpload.call(@file)
      version = nil

      Document.transaction do
        locked_document = Document.lock.find(@document.id)

        unless locked_document.matter.accepting_documents?
          raise MatterDocs::Errors::MatterNotOpenError, "The matter is not open"
        end

        verify_checkout_rules!(locked_document)

        version = build_version(locked_document, inspected)
        locked_document.update!(current_version: version)

        AuditEvents::Record.call(
          organization: locked_document.matter.organization, actor: @actor,
          action: "document.version_created", auditable: version, request: @request
        )
      end

      DocumentVersions::ProcessFileJob.perform_later(version.id)
      version
    end

    private

    def verify_checkout_rules!(document)
      return if document.checked_out_by_id.nil?
      return if document.checked_out_by_id == @actor.id

      raise MatterDocs::Errors::NotCheckoutOwnerError, "This document is checked out by another user"
    end

    def build_version(document, inspected)
      next_number = (document.document_versions.maximum(:version_number) || 0) + 1

      version = document.document_versions.create!(
        version_number: next_number,
        notes: @notes,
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
