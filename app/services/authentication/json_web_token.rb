module Authentication
  # Thin wrapper around the `jwt` gem. Access tokens are short-lived and
  # carry only the user id -- see README "Authentication" for how refresh
  # tokens / revocation would be layered on top in production.
  class JsonWebToken
    ALGORITHM = "HS256"
    ACCESS_TOKEN_TTL = 15.minutes

    def self.encode(user_id:, exp: ACCESS_TOKEN_TTL.from_now)
      payload = { user_id: user_id, exp: exp.to_i, iat: Time.current.to_i }
      JWT.encode(payload, secret, ALGORITHM)
    end

    # Raises JWT::DecodeError (or a subclass, e.g. JWT::ExpiredSignature)
    # on any invalid, tampered, or expired token -- handled centrally in
    # ApplicationController.
    def self.decode(token)
      decoded = JWT.decode(token, secret, true, algorithm: ALGORITHM).first
      ActiveSupport::HashWithIndifferentAccess.new(decoded)
    end

    def self.secret
      ENV.fetch("JWT_SECRET") { Rails.application.secret_key_base }
    end
  end
end
