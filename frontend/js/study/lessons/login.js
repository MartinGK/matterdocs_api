export const lesson = {
  id: "login",
  title: "Authentication and login",
  description:
    "What actually happens between typing a password and getting back a token: BCrypt, has_secure_password, and a short-lived JWT.",
  actionType: "login",
  difficulty: "foundation",
  topics: ["authentication", "bcrypt", "jwt", "rate-limiting", "authorization-vs-authentication"],
  request: {
    method: "POST",
    endpoint: "/api/v1/auth/login",
    parameters: ["email", "password"],
    headers: [],
  },
  flow: [
    { type: "route", label: "POST /api/v1/auth/login", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::Auth::SessionsController#create", file: "app/controllers/api/v1/auth/sessions_controller.rb" },
    { type: "service", label: "Authentication::AuthenticateUser.call(email:, password:)", file: "app/services/authentication/authenticate_user.rb" },
    { type: "model", label: "User#authenticate -- has_secure_password compares BCrypt digests", file: "app/models/user.rb" },
    { type: "side_effect", label: "One AuditEvent(\"user.logged_in\") per organization the user belongs to", file: "app/services/audit_events/record.rb" },
    { type: "service", label: "Authentication::JsonWebToken.encode(user_id:) -- HS256, 15 minute expiry", file: "app/services/authentication/json_web_token.rb" },
    { type: "serializer", label: "UserSerializer", file: "app/serializers/user_serializer.rb" },
    { type: "response", label: "HTTP 200 OK, {data: user, meta: {access_token}}" },
  ],
  predictionQuestion: {
    id: "login-predict",
    prompt:
      "Before you click Log in: name every layer this request will pass through, and what the server does with the raw password once it arrives.",
    keyPoints: [
      "The raw password is never stored or compared as plain text.",
      "AuthenticateUser looks the user up by (normalized) email first, then calls User#authenticate.",
      "A wrong password and a nonexistent email must look identical to the client.",
      "A JWT is generated only after a successful password check, not before.",
    ],
    modelAnswer:
      "The router sends POST /auth/login to Api::V1::Auth::SessionsController#create, which is one of the few actions that " +
      "skip_before_action :authenticate_user! (you can't require a token to get a token). It delegates the credential check to " +
      "Authentication::AuthenticateUser, which finds an active User by normalized email and calls user.authenticate(password) -- " +
      "a method has_secure_password generates, which BCrypt::Password.new(password_digest) == password under the hood. If that " +
      "fails, the controller returns a generic invalid_credentials error (same message whether the email doesn't exist or the " +
      "password is wrong). On success, it writes one AuditEvent per organization the user belongs to, then calls " +
      "Authentication::JsonWebToken.encode to sign a 15-minute HS256 token containing only the user id.",
  },
  interviewQuestions: [
    {
      id: "login-q1",
      kind: "mcq",
      prompt: "What does has_secure_password actually add to the User model?",
      options: [
        "A password column that Rails encrypts automatically at the database level",
        "A virtual password/password_confirmation attribute pair, a BCrypt-backed password_digest column, and an authenticate method",
        "Automatic password-strength validation with no extra configuration",
        "Session-based login, replacing the need for tokens",
      ],
      correctIndex: 1,
      topics: ["bcrypt", "authentication"],
      explanation:
        "has_secure_password (from ActiveModel, backed by bcrypt) requires a password_digest column, and adds virtual " +
        "password/password_confirmation attributes, presence + confirmation validation, and an authenticate(unencrypted_password) " +
        "instance method that does the BCrypt comparison. It does not touch the database column type, add strength rules, or " +
        "handle sessions -- this API is stateless and issues JWTs instead.",
    },
    {
      id: "login-q2",
      kind: "mcq",
      prompt: "Is the user's password stored anywhere in the database?",
      options: [
        "Yes, encrypted with a reversible cipher",
        "Yes, as plain text, protected only by database access controls",
        "No -- only a one-way BCrypt digest (password_digest) is stored; the original password can't be recovered from it",
        "No -- passwords are never persisted at all, only compared in memory during login",
      ],
      correctIndex: 2,
      topics: ["bcrypt", "authentication"],
      explanation:
        "User#password_digest holds a BCrypt hash, a deliberately slow, salted, one-way function. \"Recovering\" the password " +
        "from it isn't computationally feasible; you can only verify a *guess* by hashing it and comparing. That's exactly what " +
        "authenticate(password) does on every login.",
    },
    {
      id: "login-q3",
      kind: "free_text",
      prompt: "What's the difference between authentication and authorization, and where does each happen in this codebase?",
      keyPoints: [
        "Authentication answers \"who is making this request\" -- Authenticatable#authenticate_user! decoding the JWT.",
        "Authorization answers \"is this identified user allowed to do this specific thing\" -- Pundit policies (MatterPolicy, DocumentPolicy, ...).",
        "Authentication runs once per request, near the top (before_action); authorization runs per-action, per-record.",
        "You can be authenticated (a valid token) and still be unauthorized (a real 403 from a policy).",
      ],
      modelAnswer:
        "Authentication is \"do we know who you are\" -- in this app that's Authenticatable#authenticate_user!, which decodes " +
        "the Bearer JWT and loads the User it names, raising AuthenticationError (401) if the token is missing, malformed, or " +
        "expired. Authorization is a separate question asked afterward: \"is this specific, now-known user allowed to do this " +
        "specific thing to this specific record\" -- that's Pundit, e.g. MatterPolicy#create? or #update?, which can say no " +
        "(403 via Pundit::NotAuthorizedError) even to a perfectly valid, authenticated user.",
      topics: ["authorization-vs-authentication"],
    },
    {
      id: "login-q4",
      kind: "mcq",
      prompt: "What happens when a client sends an expired JWT to a protected endpoint?",
      options: [
        "The server automatically issues a fresh token and processes the request",
        "JWT::ExpiredSignature (a JWT::DecodeError subclass) is raised, caught by ApplicationController's rescue_from, and a 401 is returned",
        "The request succeeds, but the response includes a warning header",
        "Rails silently falls back to session-based authentication",
      ],
      correctIndex: 1,
      topics: ["jwt"],
      explanation:
        "JsonWebToken.decode calls JWT.decode(token, secret, true, algorithm: \"HS256\") with verification on, so an expired " +
        "`exp` claim raises JWT::ExpiredSignature. ApplicationController has `rescue_from JWT::DecodeError, with: :handle_unauthorized`, " +
        "which returns a generic 401 {error:{code: \"unauthorized\"}} -- deliberately the same shape as any other invalid token, " +
        "so a client can't distinguish \"expired\" from \"tampered\" from \"garbage\" by response alone.",
    },
    {
      id: "login-q5",
      kind: "free_text",
      prompt: "This API has no refresh-token endpoint. How would you add revocable token refresh without storing raw refresh tokens?",
      keyPoints: [
        "Issue a long-lived refresh token alongside the short-lived access token.",
        "Store only a hash (e.g. SHA-256, or bcrypt if you want it slow) of the refresh token server-side, never the raw value -- same principle as password_digest.",
        "A refresh call looks the hash up, rotates it (issue a new refresh token, invalidate the old hash) to detect reuse/theft.",
        "Revocation becomes possible: delete the stored hash to invalidate a session; the access token itself still can't be revoked before it expires (stateless), which is exactly why its TTL is kept short (15 minutes).",
      ],
      modelAnswer:
        "Add a RefreshToken model holding user_id, a token_digest (BCrypt or SHA-256 of the actual token, never the token " +
        "itself), and an expiry. POST /auth/login also returns a long-lived opaque refresh token; the client later exchanges it " +
        "via a new POST /auth/refresh, which looks up the digest, verifies it hasn't expired or been revoked, issues a new access " +
        "JWT, and rotates the refresh token (new one issued, old digest deleted) so a stolen-and-reused refresh token can be " +
        "detected. This is also the mechanism this app is missing for revocation -- since access JWTs are stateless and only " +
        "self-expire, the 15-minute TTL is the real bound on how long a compromised access token stays valid.",
      topics: ["jwt", "authentication"],
    },
  ],
  explanations: [
    {
      title: "Why is credential verification a service object, not a controller method or a model method?",
      body:
        "Authentication::AuthenticateUser.call(email:, password:) does one thing: given credentials, return a User or nil. " +
        "Keeping it out of the controller means SessionsController#create stays a thin translation from HTTP to domain " +
        "concepts (call the service, then either render a token or a 401). Keeping it out of User (e.g. as User.authenticate_by) " +
        "avoids coupling the model to \"active users only\" login policy -- User.active.find_by(email:) is a login-specific rule, " +
        "not a fact about what a User *is*.",
      alternative:
        "Rails 7+ ships User.authenticate_by(email:, password:) as a built-in class method that does almost the same thing. " +
        "It's a reasonable alternative for a simpler app; this codebase used a small service instead so the \"only active users " +
        "may log in\" rule and the audit-event side effect have an obvious home to grow into, rather than accreting onto a " +
        "framework-provided class method.",
      whatCouldGoWrong:
        "If AuthenticateUser ever returned different errors for \"no such user\" vs. \"wrong password\", that's a user " +
        "enumeration vulnerability -- an attacker can determine which emails have accounts. The service and controller are both " +
        "deliberately written to collapse both cases into one invalid_credentials response.",
    },
  ],
  failureScenarios: [
    {
      title: "Wrong password or unknown email",
      trigger: "AuthenticateUser.call returns nil",
      httpStatus: 401,
      code: "invalid_credentials",
      explanation:
        "The controller returns the same error for both cases on purpose -- see the explanation above on user enumeration.",
    },
    {
      title: "Inactive (deactivated) user",
      trigger: "User.active.find_by(email:) excludes deactivated accounts entirely",
      httpStatus: 401,
      code: "invalid_credentials",
      explanation:
        "A deactivated user's correct password still fails login, indistinguishably from a wrong password -- the scope is " +
        "applied before the password is even checked.",
    },
    {
      title: "Too many login attempts",
      trigger: "Rack::Attack throttles by IP and by email (see config/initializers/rack_attack.rb)",
      httpStatus: 429,
      code: "throttled",
      explanation:
        "A basic brute-force mitigation independent of the password check itself -- it triggers before AuthenticateUser is " +
        "even called.",
    },
  ],
  challenge: {
    title: "Add refresh token support without storing raw refresh tokens",
    instructions:
      "Design (and, if you want the full exercise, implement) a RefreshToken model and POST /auth/refresh endpoint. The raw " +
      "refresh token must never be persisted -- only a digest. On refresh, rotate the token (issue a new one, invalidate the " +
      "old digest) so token reuse after theft is detectable. Write a request spec proving an old, already-rotated refresh token " +
      "is rejected.",
    relevantFiles: {
      backend: [
        "app/services/authentication/json_web_token.rb",
        "app/controllers/api/v1/auth/sessions_controller.rb",
        "app/models/user.rb",
      ],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/login.js", "frontend/js/api.js", "frontend/js/state.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/auth/sessions_controller.rb",
      "app/services/authentication/authenticate_user.rb",
      "app/services/authentication/json_web_token.rb",
      "app/models/user.rb",
      "app/controllers/concerns/authenticatable.rb",
      "config/initializers/rack_attack.rb",
      "spec/requests/api/v1/auth/sessions_spec.rb",
    ],
  },
};
