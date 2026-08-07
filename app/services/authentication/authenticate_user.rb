module Authentication
  # Verifies email/password credentials. Returns the user on success, nil
  # on failure -- the controller decides how to respond, since "wrong
  # password" and "no such user" must look identical to the client.
  class AuthenticateUser
    def self.call(...)
      new(...).call
    end

    def initialize(email:, password:)
      @email = email
      @password = password
    end

    def call
      user = User.active.find_by(email: normalized_email)
      user if user&.authenticate(@password)
    end

    private

    def normalized_email
      @email.to_s.strip.downcase
    end
  end
end
