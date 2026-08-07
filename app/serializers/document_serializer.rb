class DocumentSerializer < ApplicationSerializer
  private

  def attributes
    {
      matter_id: record.matter_id.to_s,
      name: record.name,
      description: record.description,
      document_type: record.document_type,
      current_version_id: record.current_version_id&.to_s,
      current_version_number: record.current_version&.version_number,
      created_by_id: record.created_by_id.to_s,
      checked_out_by_id: record.checked_out_by_id&.to_s,
      checked_out_at: record.checked_out_at&.iso8601,
      deleted_at: record.deleted_at&.iso8601,
      created_at: record.created_at.iso8601,
      updated_at: record.updated_at.iso8601
    }
  end
end
