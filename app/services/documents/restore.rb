module Documents
  class Restore
    def self.call(...)
      new(...).call
    end

    def initialize(document:, actor:, request: nil)
      @document = document
      @actor = actor
      @request = request
    end

    def call
      @document.update!(deleted_at: nil)
      AuditEvents::Record.call(
        organization: @document.matter.organization, actor: @actor,
        action: "document.restored", auditable: @document, request: @request
      )
      @document
    end
  end
end
