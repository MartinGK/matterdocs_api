export const lesson = {
  id: "organization_selection",
  title: "Selecting an organization",
  description:
    "How multi-tenancy actually works here: the X-Organization-Id header, Current attributes, and why every business query must be scoped.",
  actionType: "organization_selection",
  difficulty: "intermediate",
  topics: ["multi-tenancy", "current-attributes", "idor", "tenant-scoping"],
  request: {
    method: "GET",
    endpoint: "/api/v1/me",
    parameters: [],
    headers: ["Authorization"],
  },
  flow: [
    { type: "route", label: "GET /api/v1/me", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::MeController#show", file: "app/controllers/api/v1/me_controller.rb" },
    { type: "middleware", label: "Authenticatable#authenticate_user! (JWT decode)", file: "app/controllers/concerns/authenticatable.rb" },
    { type: "model", label: "user.memberships.includes(:organization) -- every org this user belongs to, with its role", file: "app/models/membership.rb" },
    { type: "client", label: "Frontend: single org -> auto-select; multiple -> picker; zero -> \"no organization\" screen", file: "frontend/js/views/login.js" },
    { type: "client", label: "state.js stores selectedOrgId; every later request sends it as X-Organization-Id", file: "frontend/js/state.js" },
    { type: "middleware", label: "OrganizationScoped#set_current_organization reads that header on every later request", file: "app/controllers/concerns/organization_scoped.rb" },
  ],
  predictionQuestion: {
    id: "org-predict",
    prompt:
      "GET /me returns a list of organizations. What does the frontend do with that list, and what does the backend then do with whichever one gets picked?",
    keyPoints: [
      "/me itself is not organization-scoped -- it doesn't require X-Organization-Id.",
      "Every organization-scoped endpoint after this point requires X-Organization-Id on every single request.",
      "The backend re-verifies membership on every request; it never trusts a previously-selected org.",
      "There's no session concept of \"current org\" on the server between requests -- Current is reset every request.",
    ],
    modelAnswer:
      "The frontend picks (or lets the user pick) one organization from the memberships list and remembers its id in " +
      "localStorage. From then on, every business request attaches it as the X-Organization-Id header. On the server, " +
      "OrganizationScoped#set_current_organization runs before every organization-scoped action, looks up " +
      "Current.user.memberships.find_by(organization_id: header_value), and raises OrganizationMismatchError (403) if that " +
      "membership doesn't exist -- it never trusts the header at face value, and it never remembers the choice between requests.",
  },
  interviewQuestions: [
    {
      id: "org-q1",
      kind: "mcq",
      prompt: "How does the API verify that the authenticated user actually belongs to the organization named in X-Organization-Id?",
      options: [
        "It trusts the header, since the JWT already proved who the user is",
        "It queries the user's own memberships for one matching that organization_id, and 403s if none exists",
        "It checks a cached list of organization ids embedded in the JWT payload",
        "It only checks this on write requests, not reads",
      ],
      correctIndex: 1,
      topics: ["multi-tenancy", "idor"],
      explanation:
        "See OrganizationScoped#set_current_organization: `Current.user.memberships.find_by(organization_id:)`. The JWT only " +
        "proves identity (who), never which organizations that identity may act as -- that's re-checked, from the database, on " +
        "every single organization-scoped request, read or write.",
    },
    {
      id: "org-q2",
      kind: "free_text",
      prompt: "Why must every business query (clients, matters, documents...) be scoped to Current.organization, not just checked once at the top?",
      keyPoints: [
        "Membership headers gate which org a request claims to act on -- they don't automatically filter every query inside the action.",
        "Every model in this domain either belongs_to :organization directly, or reaches it through client/matter.",
        "Pundit's policy_scope(Model) is how that scoping is applied consistently, not ad hoc `.where` calls sprinkled per action.",
        "Missing this on even one query is a direct cross-tenant data leak, e.g. `Matter.find(params[:id])` instead of `policy_scope(Matter).find(...)`.",
      ],
      modelAnswer:
        "set_current_organization only establishes *which* organization the request claims to act on -- it doesn't touch any " +
        "of the actual data queries an action runs. If MattersController#show did `Matter.find(params[:id])`, that would happily " +
        "return a matter belonging to a completely different organization, because ActiveRecord has no idea Current.organization " +
        "exists. The actual defense is every read going through `policy_scope(Matter)` (MatterPolicy::Scope, which filters by " +
        "`organization: Current.organization`) before `.find`, so an out-of-tenant id is never even a candidate row -- it results " +
        "in ActiveRecord::RecordNotFound, not an authorization check on a record that shouldn't have been loaded at all.",
      topics: ["multi-tenancy", "idor"],
    },
    {
      id: "org-q3",
      kind: "mcq",
      prompt: "Why is \"load the record globally, then authorize it\" (e.g. Matter.find(id) then authorize matter) risky, even if authorize is correct?",
      options: [
        "It's not risky -- authorize always runs before any data is returned to the client",
        "It's slower, which is the only real downside",
        "It momentarily loads (and can leak via timing, logging, error messages, or a forgotten authorize call) a record the current tenant/user was never supposed to see at all",
        "Pundit doesn't support this pattern",
      ],
      correctIndex: 2,
      topics: ["idor", "tenant-scoping"],
      explanation:
        "Beyond the \"what if someone forgets to call authorize\" risk, a globally-loaded record can leak through other " +
        "channels before authorization even runs: an exception's backtrace/log line, an eager-loaded association, an N+1 debug " +
        "log, or subtly different response *timing* between \"exists but forbidden\" and \"truly doesn't exist\" (a timing-based " +
        "enumeration channel). Scoping the query itself (policy_scope(Matter).find(id)) means a cross-tenant id simply isn't a " +
        "candidate row -- there's nothing to leak, because it was never fetched.",
    },
    {
      id: "org-q4",
      kind: "free_text",
      prompt: "What should a request for another organization's matter (by guessing/incrementing its id) return, and why?",
      keyPoints: [
        "404 Not Found, not 403 Forbidden.",
        "A 403 would confirm the id exists and belongs to someone else -- an information leak (enumeration).",
        "This app's handle_not_found comment says so explicitly: it must not reveal whether a record exists at all.",
        "The same 404 must also be returned for a truly nonexistent id, so the two cases are indistinguishable.",
      ],
      modelAnswer:
        "It must return 404, identical in every way to a truly nonexistent id -- never 403. A 403 would leak that the id " +
        "*does* exist, just not to you, which is enough for an attacker to enumerate valid matter ids across the whole system " +
        "one guess at a time. ApplicationController#handle_not_found's own comment states this directly: not-found responses " +
        "\"must not reveal whether a record exists at all.\" This app's tenant_isolation_spec.rb has a dedicated test asserting " +
        "the 404 payload is byte-for-byte identical for both cases.",
      topics: ["idor", "tenant-scoping"],
    },
  ],
  explanations: [
    {
      title: "Why ActiveSupport::CurrentAttributes (Current) instead of passing organization/user through every method call?",
      body:
        "Current.user/organization/membership are set once per request (in Authenticatable and OrganizationScoped) and read " +
        "from dozens of places afterward -- policies, services, audit logging -- without threading them through every method " +
        "signature. Rails resets all CurrentAttributes automatically after each request (and between test examples), so there's " +
        "no risk of one request's tenant leaking into the next on a reused thread/worker.",
      alternative:
        "The explicit alternative is passing `organization:`/`actor:` as a parameter through every controller action, policy, " +
        "and service call. That's more verbose but arguably more obviously safe, since it's impossible to *forget* to set Current " +
        "in some rarely-hit action. This codebase chooses Current for ergonomics in policies (`ApplicationPolicy#membership` reads " +
        "`Current.membership` without the caller passing it), at the cost of that implicit dependency being easy to overlook.",
      whatCouldGoWrong:
        "A global default_scope keyed on Current.organization would be the *dangerous* version of this idea -- it would look " +
        "safe (every query \"automatically\" filtered) but silently break console/admin/background-job code where Current isn't " +
        "set, and it would be nearly impossible to reason about when a query needs to cross tenants deliberately (e.g. an " +
        "internal report). That's exactly why this codebase uses explicit `policy_scope` calls per action instead of a " +
        "default_scope.",
    },
  ],
  failureScenarios: [
    {
      title: "X-Organization-Id header missing",
      trigger: "request.headers[\"X-Organization-Id\"].presence is blank",
      httpStatus: 400,
      code: "organization_not_selected",
      explanation: "A deliberately distinct error from \"you don't belong to this org\" -- this one means the client forgot the header entirely.",
    },
    {
      title: "User doesn't belong to the named organization",
      trigger: "Current.user.memberships.find_by(organization_id:) returns nil",
      httpStatus: 403,
      code: "organization_mismatch",
      explanation: "The organization itself may exist; the current user simply has no Membership row for it.",
    },
  ],
  challenge: {
    title: "Write a request spec proving another organization's matter can't be accessed by ID",
    instructions:
      "Create a matter under Organization A. As a user who belongs only to Organization B (with valid auth + the correct " +
      "X-Organization-Id for B), request GET /api/v1/matters/:id for Organization A's matter. Assert 404, and assert the " +
      "response body is identical in shape to requesting a truly nonexistent id.",
    relevantFiles: {
      backend: ["spec/requests/api/v1/tenant_isolation_spec.rb", "app/policies/matter_policy.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/login.js", "frontend/js/state.js", "frontend/js/app.js"],
    backend: [
      "app/controllers/concerns/organization_scoped.rb",
      "app/models/current.rb",
      "app/models/membership.rb",
      "app/policies/matter_policy.rb",
      "app/controllers/application_controller.rb",
      "spec/requests/api/v1/tenant_isolation_spec.rb",
    ],
  },
  debugScenario: {
    title: "A user accessed a document from another organization by modifying the document ID",
    bugDescription:
      "A support ticket reports that a user in Organization B was able to view a document that belongs to Organization A, " +
      "just by changing the :id in the URL /documents/:id.",
    observedBehavior: "GET /api/v1/documents/999 (belonging to org A) returns 200 with the document, from a session scoped to org B.",
    expectedBehavior: "The same request should return 404, identical to a nonexistent id.",
    relevantFiles: [
      "app/controllers/api/v1/documents_controller.rb",
      "app/policies/document_policy.rb",
      "app/policies/matter_policy.rb",
    ],
    hints: [
      "Look at DocumentsController#set_document. What does it call `.find` on -- an unscoped Document, or something already narrowed?",
      "DocumentPolicy::Scope resolves through MatterPolicy::Scope. What would break the chain?",
      "This class of bug is almost always a `Model.find(params[:id])` that should have been `policy_scope(Model).find(params[:id])`.",
    ],
    investigationSteps: [
      "Reproduce: create documents in two different organizations, request one with the other's credentials.",
      "Check whether the controller action loads the record through policy_scope at all.",
      "If it does, check whether DocumentPolicy::Scope#resolve actually filters by the accessible matter ids, or accidentally returns `scope.all`.",
    ],
    explanation:
      "The real implementation in this repo does this correctly: `set_document` calls `policy_scope(Document.kept).find(params[:id])`, " +
      "and DocumentPolicy::Scope#resolve narrows by `matter_id: accessible_matter_ids` (which itself comes from " +
      "MatterPolicy::Scope, i.e. matters in Current.organization the user can see). The bug this scenario describes is what " +
      "happens if either of those two links is skipped -- e.g. `Document.find(params[:id])` instead of the scoped version, or a " +
      "Scope#resolve that returns `scope.all` unconditionally.",
    exampleFix:
      "def set_document\n  @document = policy_scope(Document.kept).find(params[:id])\nend\n\n# DocumentPolicy::Scope\ndef resolve\n  accessible_matter_ids = MatterPolicy::Scope.new(user, Matter).resolve.select(:id)\n  scope.where(matter_id: accessible_matter_ids)\nend",
  },
};
