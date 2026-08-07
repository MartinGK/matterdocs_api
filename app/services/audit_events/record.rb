module AuditEvents
  # Writes a single append-only AuditEvent row. Kept as a service (rather
  # than a model callback) because the interesting inputs -- actor,
  # request IP/user agent -- come from the controller layer, not from the
  # record being audited.
  class Record
    def self.call(...)
      new(...).call
    end

    def initialize(organization:, action:, auditable:, actor: nil, metadata: {}, request: nil)
      @organization = organization
      @action = action
      @auditable = auditable
      @actor = actor
      @metadata = metadata
      @request = request
    end

    def call
      AuditEvent.create!(
        organization: @organization,
        actor: @actor,
        action: @action,
        auditable: @auditable,
        metadata: @metadata,
        ip_address: @request&.remote_ip,
        user_agent: @request&.user_agent
      )
    end
  end
end
