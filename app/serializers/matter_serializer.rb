class MatterSerializer < ApplicationSerializer
  private

  def attributes
    {
      name: record.name,
      reference_number: record.reference_number,
      description: record.description,
      status: record.status,
      client_id: record.client_id.to_s,
      opened_at: record.opened_at&.iso8601,
      closed_at: record.closed_at&.iso8601,
      created_at: record.created_at.iso8601,
      updated_at: record.updated_at.iso8601
    }
  end
end
