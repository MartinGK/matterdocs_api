class AuditEventSerializer < ApplicationSerializer
  private

  def attributes
    {
      organization_id: record.organization_id.to_s,
      actor_id: record.actor_id&.to_s,
      action: record.action,
      auditable_type: record.auditable_type,
      auditable_id: record.auditable_id.to_s,
      metadata: record.metadata,
      ip_address: record.ip_address&.to_s,
      user_agent: record.user_agent,
      created_at: record.created_at.iso8601
    }
  end
end
