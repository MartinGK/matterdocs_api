class DocumentVersionSerializer < ApplicationSerializer
  private

  def attributes
    {
      document_id: record.document_id.to_s,
      version_number: record.version_number,
      notes: record.notes,
      checksum: record.checksum,
      file_size: record.file_size,
      content_type: record.content_type,
      filename: record.file.attached? ? record.file.filename.to_s : nil,
      created_by_id: record.created_by_id.to_s,
      created_at: record.created_at.iso8601
    }
  end
end
