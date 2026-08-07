# Request-scoped context, reset automatically after each request by Rails.
# `membership` is the authenticated user's Membership row in `organization`
# -- cached here so controllers/policies don't re-query it repeatedly to
# check the caller's organization role.
class Current < ActiveSupport::CurrentAttributes
  attribute :user, :organization, :membership, :request_id
end
