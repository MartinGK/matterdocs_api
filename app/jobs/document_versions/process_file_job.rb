module DocumentVersions
  # Recomputes a version's checksum, size, and real content type directly
  # from the stored file, after it's already been created with a
  # synchronously-computed (equally trustworthy) first pass -- this job's
  # job is to be the authoritative, retryable source of truth, not the
  # only source. Safe to retry: recomputing from the same immutable blob
  # always yields the same result, and DocumentVersion#update! is a no-op
  # write if nothing changed, so there are no duplicated side effects.
  class ProcessFileJob < ApplicationJob
    queue_as :default

    def perform(document_version_id)
      version = DocumentVersion.find_by(id: document_version_id)
      return unless version&.file&.attached?

      version.file.blob.open do |tempfile|
        version.update!(
          checksum: Digest::SHA256.file(tempfile.path).hexdigest,
          file_size: tempfile.size,
          content_type: Marcel::MimeType.for(tempfile, name: version.file.filename.to_s)
        )
      end
    end
  end
end
