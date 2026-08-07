module Matters
  # Creates a matter and makes its creator its first owner, in one
  # transaction, so a matter is never left without anyone able to manage
  # it.
  class Create
    def self.call(...)
      new(...).call
    end

    def initialize(client:, attributes:, actor:, request: nil)
      @client = client
      @attributes = attributes
      @actor = actor
      @request = request
    end

    def call
      matter = nil

      ActiveRecord::Base.transaction do
        matter = @client.matters.create!(@attributes.merge(opened_at: Time.current))
        matter.matter_memberships.create!(user: @actor, role: :owner)
        AuditEvents::Record.call(
          organization: @client.organization,
          actor: @actor,
          action: "matter.created",
          auditable: matter,
          request: @request
        )
      end

      matter
    end
  end
end
