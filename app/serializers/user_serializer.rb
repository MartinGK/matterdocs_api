class UserSerializer < ApplicationSerializer
  private

  def attributes
    {
      email: record.email,
      first_name: record.first_name,
      last_name: record.last_name,
      active: record.active,
      created_at: record.created_at.iso8601
    }
  end
end
