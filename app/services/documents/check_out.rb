module Documents
  # Pessimistic lock for the same reason as CreateVersion: two simultaneous
  # checkout requests must not both succeed. Without the lock, both could
  # read checked_out_by_id as nil and both write themselves in as the
  # owner; the second write would just silently overwrite the first.
  class CheckOut
    def self.call(...)
      new(...).call
    end

    def initialize(document:, actor:, request: nil)
      @document = document
      @actor = actor
      @request = request
    end

    def call
      document = nil

      Document.transaction do
        locked = Document.lock.find(@document.id)

        if locked.checked_out_by_id.present?
          raise MatterDocs::Errors::DocumentCheckedOutError, "This document is already checked out"
        end

        locked.update!(checked_out_by: @actor, checked_out_at: Time.current)
        AuditEvents::Record.call(
          organization: locked.matter.organization, actor: @actor,
          action: "document.checked_out", auditable: locked, request: @request
        )
        document = locked
      end

      document
    end
  end
end
