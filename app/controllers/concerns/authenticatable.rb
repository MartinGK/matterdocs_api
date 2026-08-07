# JWT authentication for the API. Included by BaseController so every
# endpoint requires a valid access token unless explicitly opted out
# (see registrations/sessions controllers) with `skip_before_action`.
module Authenticatable
  extend ActiveSupport::Concern

  included do
    before_action :authenticate_user!
  end

  # Pundit's default `pundit_user` delegates to `current_user`.
  def current_user
    Current.user
  end

  private

  def authenticate_user!
    token = bearer_token
    raise MatterDocs::Errors::AuthenticationError, "Missing authentication token" if token.blank?

    payload = Authentication::JsonWebToken.decode(token)
    user = User.active.find_by(id: payload[:user_id])
    raise MatterDocs::Errors::AuthenticationError, "Invalid authentication token" unless user

    Current.user = user
    Current.request_id = request.request_id
  end

  def bearer_token
    header = request.headers["Authorization"]
    return nil unless header&.start_with?("Bearer ")

    header.delete_prefix("Bearer ").strip.presence
  end
end
