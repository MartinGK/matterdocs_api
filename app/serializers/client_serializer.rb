class ClientSerializer < ApplicationSerializer
  private

  def attributes
    {
      name: record.name,
      reference_number: record.reference_number,
      active: record.active,
      organization_id: record.organization_id.to_s,
      created_at: record.created_at.iso8601,
      updated_at: record.updated_at.iso8601
    }
  end
end
