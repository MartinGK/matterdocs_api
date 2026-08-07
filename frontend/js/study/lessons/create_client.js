export const lesson = {
  id: "create_client",
  title: "Creating a client",
  description: "The most ordinary-looking write in the app -- and still the right place to see strong params, validations, and a matching DB constraint working together.",
  actionType: "create_client",
  difficulty: "foundation",
  topics: ["strong-parameters", "validations", "unique-constraints", "http-status-codes", "mass-assignment"],
  request: {
    method: "POST",
    endpoint: "/api/v1/clients",
    parameters: ["client[name]", "client[reference_number]", "client[active]"],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "POST /api/v1/clients", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::ClientsController#create", file: "app/controllers/api/v1/clients_controller.rb" },
    { type: "policy", label: "ClientPolicy#create? -- any member except an assistant", file: "app/policies/client_policy.rb" },
    { type: "params", label: "client_params = params.require(:client).permit(:name, :reference_number, :active)", file: "app/controllers/api/v1/clients_controller.rb" },
    { type: "model", label: "Current.organization.clients.new(client_params) -- org assigned by association, never client input", file: "app/models/client.rb" },
    { type: "validation", label: "validates :reference_number, uniqueness: { scope: :organization_id }", file: "app/models/client.rb" },
    { type: "constraint", label: "Matching unique index (organization_id, reference_number) -- the real, race-proof guarantee" },
    { type: "side_effect", label: "AuditEvent(\"client.created\") recorded", file: "app/services/audit_events/record.rb" },
    { type: "serializer", label: "ClientSerializer", file: "app/serializers/client_serializer.rb" },
    { type: "response", label: "HTTP 201 Created, {data: client}" },
  ],
  predictionQuestion: {
    id: "client-predict",
    prompt: "If you submit a duplicate reference_number for the same organization, exactly where does the rejection happen, and what does the client see?",
    keyPoints: [
      "Client.save! raises ActiveRecord::RecordInvalid before any SQL INSERT is attempted, in the common case.",
      "ApplicationController's rescue_from ActiveRecord::RecordInvalid turns that into a 422 with field-level details.",
      "The DB's unique index is a second, redundant layer that only matters under a race.",
    ],
    modelAnswer:
      "Client.save! runs validations first; the uniqueness validation issues a SELECT to check for an existing row with the " +
      "same reference_number scoped to organization_id, finds one, and adds an error -- save! then raises " +
      "ActiveRecord::RecordInvalid before any INSERT is attempted. ApplicationController's rescue_from turns that into a 422 " +
      "{error:{code:\"validation_error\", details:{reference_number:[...]}}}. The database's own unique index never even gets " +
      "exercised in this single-request case -- it exists for the race condition where two requests both pass the validation's " +
      "SELECT before either commits.",
  },
  interviewQuestions: [
    {
      id: "client-q1",
      kind: "free_text",
      prompt: "Why does this app use both a Rails uniqueness validation and a database unique index for the same rule?",
      keyPoints: [
        "The Rails validation gives a fast, friendly 422 with a field-level message in the common (non-racing) case.",
        "A validation alone has a TOCTOU (time-of-check to time-of-time-of-use) gap: two concurrent requests can both pass the SELECT before either commits its INSERT.",
        "The DB unique index is the actual guarantee -- it can't be raced, because the database enforces it at commit time.",
        "Without the index, a race produces two \"unique\" rows that are actually duplicates; with it, the loser gets an ActiveRecord::RecordNotUnique / a 500 unless the app rescues it.",
      ],
      modelAnswer:
        "The Rails validation exists for the common case: a fast in-request check that produces a clean 422 with a specific " +
        "field error, good UX. It is not, by itself, race-proof -- two concurrent create requests can both run the validation's " +
        "SELECT, both find no existing duplicate, and both proceed to INSERT. The database's unique index is what actually " +
        "prevents the duplicate from existing at all: the second INSERT fails at the database level regardless of timing. " +
        "This app keeps both because they serve different jobs -- one is UX, the other is a correctness guarantee -- see " +
        "clients migration: index_clients_on_organization_id_and_reference_number, unique: true.",
      topics: ["unique-constraints", "validations"],
    },
    {
      id: "client-q2",
      kind: "mcq",
      prompt: "What does params.require(:client).permit(:name, :reference_number, :active) protect against?",
      options: [
        "SQL injection",
        "Mass assignment -- a client sending extra attributes (e.g. organization_id) that would otherwise be written straight onto the model",
        "Cross-site scripting in the rendered response",
        "Duplicate reference numbers",
      ],
      correctIndex: 1,
      topics: ["strong-parameters", "mass-assignment"],
      explanation:
        "Strong parameters is specifically a mass-assignment guard: it whitelists exactly which incoming keys are allowed to " +
        "flow into `.new`/`.update`. Without it, a client could include `organization_id` in the request body and (if the " +
        "controller did `client_params` = raw params) assign a client to an organization other than Current.organization -- " +
        "note this app additionally never reads organization_id from params at all; it's set via `Current.organization.clients.new`, " +
        "a second, independent layer against exactly this.",
    },
    {
      id: "client-q3",
      kind: "mcq",
      prompt: "What HTTP status code should a successful client creation return?",
      options: ["200 OK", "201 Created", "202 Accepted", "204 No Content"],
      correctIndex: 1,
      topics: ["http-status-codes"],
      explanation:
        "201 Created is the correct status for \"a new resource was created as a direct result of this request\" -- 200 is " +
        "for a successful request that isn't specifically resource-creation, 202 implies asynchronous/deferred processing, and " +
        "204 means no body (used here for destroy actions instead).",
    },
    {
      id: "client-q4",
      kind: "free_text",
      prompt: "What is mass assignment, concretely, in terms of what an attacker would try to send?",
      keyPoints: [
        "Sending extra, unexpected fields in the request body hoping they get written to the model.",
        "Classic example: sending {\"user\":{\"email\":\"x\",\"admin\":true}} against an endpoint that only meant to accept email.",
        "In this app's shape, a mass-assignment attempt on client creation could try organization_id, or id itself.",
        "Strong parameters defends against it by whitelisting, not blacklisting.",
      ],
      modelAnswer:
        "Mass assignment is when a create/update endpoint blindly passes an entire incoming params hash into `Model.new`/`.update`, " +
        "so any attribute the model happens to have becomes attacker-controllable, not just the ones the form/API was designed " +
        "to expose. The canonical Rails example is a signup form leaking `admin: true` because the params hash was passed " +
        "through unfiltered. `params.require(:client).permit(:name, :reference_number, :active)` is a whitelist -- only those " +
        "three keys are ever extracted, so sending `organization_id` or `id` in the body has zero effect regardless of what " +
        "the model would otherwise accept.",
      topics: ["mass-assignment", "strong-parameters"],
    },
  ],
  explanations: [
    {
      title: "Why Current.organization.clients.new(...) instead of Client.new(client_params.merge(organization: Current.organization))?",
      body:
        "Building the record through the association (`Current.organization.clients.new`) makes the tenant assignment " +
        "structural rather than a value that has to be remembered on every create action -- there is no code path here where " +
        "organization_id could accidentally come from params, because params was never given the chance to supply it.",
      alternative:
        "An explicit `Client.new(client_params.merge(organization_id: Current.organization.id))` would behave identically " +
        "today, but every future edit to client_params risks accidentally widening the permit list to include organization_id " +
        "and silently reintroducing a tenant-assignment vulnerability. The association form makes that class of mistake " +
        "structurally impossible rather than relying on someone remembering not to permit it.",
      whatCouldGoWrong:
        "If a future change moved this back to `Client.new(client_params)` with `organization_id` accidentally added to the " +
        "permit list, a request could create a client under an arbitrary organization_id, bypassing tenant isolation entirely.",
    },
  ],
  failureScenarios: [
    {
      title: "Missing required field",
      trigger: "params.require(:client) raises ActionController::ParameterMissing, or a permitted-but-blank required attribute fails presence validation",
      httpStatus: 422,
      code: "validation_error",
      explanation: "Both paths converge on the same {error:{code:\"validation_error\", details:{...}}} shape.",
    },
    {
      title: "Duplicate reference_number in the same organization",
      trigger: "Client uniqueness validation (and, under a race, the DB unique index)",
      httpStatus: 422,
      code: "validation_error",
      explanation: "See the prediction question above for the full validation-vs-index breakdown.",
    },
    {
      title: "Assistant role attempts to create a client",
      trigger: "ClientPolicy#create? returns false for an assistant membership",
      httpStatus: 403,
      code: "forbidden",
      explanation: "Reduced-write support role -- see ClientPolicy's own comment on why assistants are excluded from writes.",
    },
  ],
  challenge: {
    title: "Audit a uniqueness rule that's missing its database constraint",
    instructions:
      "Every uniqueness validation currently in this codebase (Client#reference_number, Matter#reference_number, " +
      "MatterMembership#user_id, DocumentVersion#version_number, User#email) already has a matching unique index -- good " +
      "practice, but check it yourself in db/schema.rb. Client#name, however, has neither a uniqueness validation nor an " +
      "index. Decide: should two clients in the same organization be allowed to share a name? If not, add both a Rails " +
      "validation and a migration adding the matching unique index, following the same (scope: :organization_id) pattern " +
      "reference_number already uses.",
    relevantFiles: {
      backend: ["app/models/client.rb", "db/schema.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/clients.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/clients_controller.rb",
      "app/policies/client_policy.rb",
      "app/models/client.rb",
      "app/serializers/client_serializer.rb",
      "spec/requests/api/v1/clients_spec.rb",
      "spec/models/client_spec.rb",
    ],
  },
};
