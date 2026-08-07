module Matters
  class AddMember
    def self.call(...)
      new(...).call
    end

    def initialize(matter:, user:, role:, actor:, request: nil)
      @matter = matter
      @user = user
      @role = role
      @actor = actor
      @request = request
    end

    def call
      membership = nil

      ActiveRecord::Base.transaction do
        membership = @matter.matter_memberships.create!(user: @user, role: @role)
        AuditEvents::Record.call(
          organization: @matter.organization,
          actor: @actor,
          action: "matter.member_added",
          auditable: @matter,
          metadata: { user_id: @user.id, role: membership.role },
          request: @request
        )
      end

      membership
    end
  end
end
