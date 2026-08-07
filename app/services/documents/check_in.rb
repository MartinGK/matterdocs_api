module Documents
  # "The user who checked it out or a matter owner can release it." The
  # policy layer already confirmed the actor is at least an editor on the
  # matter (see DocumentPolicy#check_in?); this service enforces the
  # narrower, state-dependent rule of *whose* checkout this actually is,
  # under the same lock used for checkout itself for consistency.
  class CheckIn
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

        if locked.checked_out_by_id.nil?
          raise MatterDocs::Errors::DocumentNotCheckedOutError, "This document is not checked out"
        end

        unless can_release?(locked)
          raise MatterDocs::Errors::NotCheckoutOwnerError,
                "Only the user who checked this out or a matter owner can release it"
        end

        locked.update!(checked_out_by: nil, checked_out_at: nil)
        AuditEvents::Record.call(
          organization: locked.matter.organization, actor: @actor,
          action: "document.checked_in", auditable: locked, request: @request
        )
        document = locked
      end

      document
    end

    private

    def can_release?(document)
      return true if document.checked_out_by_id == @actor.id

      document.matter.membership_for(@actor)&.owner? ||
        @actor.memberships.exists?(organization_id: document.matter.organization_id, role: :admin)
    end
  end
end
