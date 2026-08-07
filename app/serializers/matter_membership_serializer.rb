class MatterMembershipSerializer < ApplicationSerializer
  private

  def attributes
    {
      matter_id: record.matter_id.to_s,
      user_id: record.user_id.to_s,
      role: record.role,
      user_email: record.user.email,
      user_full_name: record.user.full_name,
      created_at: record.created_at.iso8601,
      updated_at: record.updated_at.iso8601
    }
  end
end
