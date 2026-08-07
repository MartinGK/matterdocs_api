module Matters
  class Close
    def self.call(...)
      new(...).call
    end

    def initialize(matter:, actor:, request: nil)
      @matter = matter
      @actor = actor
      @request = request
    end

    def call
      ActiveRecord::Base.transaction do
        @matter.update!(status: :closed, closed_at: Time.current)
        AuditEvents::Record.call(
          organization: @matter.organization,
          actor: @actor,
          action: "matter.updated",
          auditable: @matter,
          metadata: { change: "closed" },
          request: @request
        )
      end

      @matter
    end
  end
end
