export const lesson = {
  id: "create_matter",
  title: "Creating a Matter",
  description:
    "Matter is the aggregate root of this whole domain: everything else (documents, members, audit trail) hangs off it. This is the fullest example of controller / policy / service / transaction working together.",
  actionType: "create_matter",
  difficulty: "intermediate",
  topics: ["service-objects", "transactions", "authorization", "audit-logging", "domain-modeling", "aggregate-root"],
  request: {
    method: "POST",
    endpoint: "/api/v1/matters",
    parameters: ["matter[client_id]", "matter[name]", "matter[description]", "matter[reference_number]"],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "POST /api/v1/matters", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::MattersController#create", file: "app/controllers/api/v1/matters_controller.rb" },
    { type: "middleware", label: "Authenticatable#authenticate_user! (JWT decode)", file: "app/controllers/concerns/authenticatable.rb" },
    { type: "middleware", label: "OrganizationScoped#set_current_organization (X-Organization-Id)", file: "app/controllers/concerns/organization_scoped.rb" },
    { type: "policy_scope", label: "policy_scope(Client) -- the client must belong to Current.organization", file: "app/policies/client_policy.rb" },
    { type: "policy", label: "MatterPolicy#create? -- must have a membership, and not be an assistant", file: "app/policies/matter_policy.rb" },
    { type: "service", label: "Matters::Create.call(client:, attributes:, actor:)", file: "app/services/matters/create.rb" },
    { type: "transaction", label: "ActiveRecord::Base.transaction" },
    { type: "model", label: "Matter created (organization inherited from client, not from params)", file: "app/models/matter.rb" },
    { type: "model", label: "MatterMembership created with role: owner -- the actor becomes the matter's first owner", file: "app/models/matter_membership.rb" },
    { type: "side_effect", label: "AuditEvent(\"matter.created\") recorded, inside the same transaction", file: "app/services/audit_events/record.rb" },
    { type: "serializer", label: "MatterSerializer", file: "app/serializers/matter_serializer.rb" },
    { type: "response", label: "HTTP 201 Created, {data: matter}" },
  ],
  predictionQuestion: {
    id: "matter-predict",
    prompt:
      "Before you submit the New Matter form: which record(s) get written to the database, in what order, and what happens if the second one fails?",
    keyPoints: [
      "Two inserts happen: the Matter itself, and a MatterMembership row making the creator its owner.",
      "Both happen inside one ActiveRecord::Base.transaction, in Matters::Create.",
      "If the MatterMembership insert fails for any reason, the Matter insert is rolled back too -- there is no code path that leaves a matter with zero owners.",
      "The audit event is written inside the same transaction, so a failed audit write also rolls back the matter creation.",
    ],
    modelAnswer:
      "Matters::Create wraps everything in one ActiveRecord::Base.transaction: it creates the Matter under the given client, " +
      "then immediately creates a MatterMembership for the actor with role: :owner, then records an AuditEvent. All three " +
      "statements commit together or not at all -- if MatterMembership#create! raised (e.g. a validation failure), the whole " +
      "transaction rolls back and the Matter row is never actually persisted, even though `.create!` ran first in program order. " +
      "This guarantees a matter is never left ownerless, which matters because MatterPolicy's update/close/archive checks require " +
      "an owner-or-admin -- an ownerless matter would become unmanageable by anyone except an org admin.",
  },
  interviewQuestions: [
    {
      id: "matter-q1",
      kind: "free_text",
      prompt: "Why is Matter more central to this domain than Document, even though documents are what users spend most of their time on?",
      keyPoints: [
        "Matter is the aggregate root: Documents, MatterMemberships, and the audit trail all hang off a Matter (directly or via Document->Matter).",
        "Access control is anchored on Matter: MatterPolicy#matter_role_at_least? gates Document actions too (DocumentPolicy delegates to record.matter).",
        "A Matter's lifecycle (open/closed/archived) gates whether its documents can even be created/versioned (Matter#accepting_documents?).",
        "Matter is what a MatterMembership grants a role on -- there's no per-document role, only per-matter.",
      ],
      modelAnswer:
        "In this domain, Matter is the aggregate root: every Document belongs_to :matter, every permission check ultimately " +
        "traces back to a MatterMembership on a specific Matter (DocumentPolicy#create? literally calls " +
        "matter_role_at_least?(record.matter, :editor) -- there is no independent per-document role), and a Matter's own status " +
        "(open/closed/archived) governs whether its documents can receive new versions at all (Matter#accepting_documents?). " +
        "Documents are what users interact with most, but they have no independent existence, access model, or lifecycle outside " +
        "the Matter that owns them.",
      topics: ["domain-modeling", "aggregate-root"],
    },
    {
      id: "matter-q2",
      kind: "mcq",
      prompt: "Why isn't the whole \"create matter, add owner membership, write audit event\" workflow just written directly inside MattersController#create?",
      options: [
        "Controllers in Rails can't contain more than a few lines of code",
        "It would work identically, but it would be harder to unit-test in isolation from HTTP/Rails routing, and harder to reuse from another entry point (e.g. a future admin console or bulk-import job)",
        "Pundit requires all business logic to live in a service object",
        "ActiveRecord transactions can't be opened from inside a controller",
      ],
      correctIndex: 1,
      topics: ["service-objects"],
      explanation:
        "This is a design-taste question, not a hard framework rule -- ActiveRecord::Base.transaction works fine inside a " +
        "controller action. The reason Matters::Create.call exists as a plain Ruby object is testability (spec/services/matters/create_spec.rb " +
        "exercises the transaction/rollback behavior with zero HTTP overhead) and reuse (the same multi-step, transactional workflow " +
        "could be called from a Rake task, a console script, or a future bulk-import feature without duplicating it into another controller).",
    },
    {
      id: "matter-q3",
      kind: "free_text",
      prompt: "What should happen if matter creation succeeds but creating the owner MatterMembership fails?",
      keyPoints: [
        "Nothing should be persisted -- the matter creation itself must roll back too.",
        "This is exactly what ActiveRecord::Base.transaction guarantees: all-or-nothing within the block.",
        "The alternative (matter persists, membership doesn't) produces an ownerless matter that no one but an org admin could manage.",
        "The client should see one clean error (422/500 depending on the failure), not a partially-created resource.",
      ],
      modelAnswer:
        "It must not leave a persisted, ownerless Matter -- both inserts (and the audit event) live inside one " +
        "ActiveRecord::Base.transaction in Matters::Create, so a failure in the MatterMembership#create! call raises inside the " +
        "block and rolls back the entire transaction, including the Matter row that was created earlier in the same block. The " +
        "client sees a single failed request, not a matter that silently has no owner -- which matters concretely, because " +
        "MatterPolicy#update?/#close?/#archive? all require an owner-level MatterMembership (or org admin), so an ownerless matter " +
        "would be unmanageable by its own creator.",
      topics: ["transactions"],
    },
    {
      id: "matter-q4",
      kind: "mcq",
      prompt: "As a rule of thumb in this codebase, what belongs in a model versus a service object?",
      options: [
        "Models hold nothing but column definitions; all logic is in services",
        "Models hold validations, associations, and behavior intrinsic to a single record (e.g. Matter#accepting_documents?); services coordinate multi-step, multi-record, transactional workflows with request-level inputs like the current actor",
        "Services are only for talking to external APIs",
        "It's arbitrary and this codebase mixes both styles without a pattern",
      ],
      correctIndex: 1,
      topics: ["domain-modeling", "service-objects"],
      explanation:
        "Matter#accepting_documents? is a good example of what belongs on the model: a pure predicate about the record's own " +
        "state, no side effects, no external inputs. Matters::Create is a good example of what doesn't: it needs an actor (who's " +
        "creating this), coordinates two different models plus an audit write, and must be transactional -- none of which is a " +
        "natural fit for a model method, which shouldn't need to know who the current user is.",
    },
  ],
  sqlExamples: [
    {
      title: "Resolving the client (tenant-scoped)",
      sql:
        'SELECT "clients".* FROM "clients"\nWHERE "clients"."organization_id" = 42\n  AND "clients"."id" = 7\nLIMIT 1;',
      why: "policy_scope(Client).find(matter_params[:client_id]) -- the organization_id filter is what makes a foreign client id simply not a candidate row, rather than a row that gets authorized against and rejected.",
      index: "index_clients_on_organization_id (present) makes this an index scan, not a sequential scan.",
      partOfTransaction: false,
      nPlusOneRisk: false,
    },
    {
      title: "Creating the Matter",
      sql:
        'INSERT INTO "matters" ("client_id", "organization_id", "name", "reference_number", "opened_at", ...)\nVALUES (7, 42, \'New Matter\', \'M-100\', now(), ...)\nRETURNING "id";',
      why: "The organization_id is set by Matter's own before_validation callback from client.organization_id -- never taken from request params.",
      index: "index_matters_on_organization_id_and_reference_number (unique) backs the uniqueness validation above it.",
      partOfTransaction: true,
      nPlusOneRisk: false,
    },
    {
      title: "Making the creator the first owner",
      sql:
        'INSERT INTO "matter_memberships" ("matter_id", "user_id", "role", ...)\nVALUES (501, 12, 2, ...)\nRETURNING "id"; -- role 2 = owner',
      why: "Runs in the same transaction as the Matter insert -- see the transactions lesson content above for what happens if this fails.",
      index: "index_matter_memberships_on_matter_id_and_user_id (unique) prevents a duplicate membership even under a race.",
      partOfTransaction: true,
      nPlusOneRisk: false,
    },
  ],
  explanations: [
    {
      title: "Why does Matters::Create take client: as an argument instead of matter_params[:client_id]?",
      body:
        "The controller resolves the client first, through `policy_scope(Client).find(matter_params[:client_id])` -- this is " +
        "itself a tenant-isolation check (a client id from another organization simply isn't a candidate row) and an existence " +
        "check (404 if it doesn't resolve) before Matters::Create ever runs. By the time the service receives `client:`, it's " +
        "already a real, authorized, same-organization Client record -- the service doesn't need to (and shouldn't have to) " +
        "re-verify tenancy itself.",
      alternative:
        "The service could instead accept a raw client_id and do its own `Client.find` -- but that would either duplicate the " +
        "tenant-scoping logic inside the service (repetition, and a second place that logic can drift out of sync with the " +
        "policy) or skip it entirely (a tenant-isolation bug). Accepting an already-resolved, already-authorized object keeps " +
        "that responsibility in exactly one place.",
      whatCouldGoWrong:
        "If a future caller of Matters::Create.call constructed its own Client lookup without going through policy_scope " +
        "(e.g. a console script doing Client.find(id)), it would bypass tenant isolation entirely -- the service has no way to " +
        "detect that its `client:` argument wasn't properly scoped, because by design it trusts its caller on that point.",
    },
  ],
  failureScenarios: [
    {
      title: "Client belongs to a different organization",
      trigger: "policy_scope(Client).find(matter_params[:client_id]) can't find it -- it isn't a candidate row at all",
      httpStatus: 404,
      code: "not_found",
      explanation: "Not a 403 -- see the organization-selection lesson on why cross-tenant ids must look identical to nonexistent ones.",
    },
    {
      title: "Assistant role attempts to create a matter",
      trigger: "MatterPolicy#create? returns false (membership.assistant?)",
      httpStatus: 403,
      code: "forbidden",
      explanation: "Assistants can view/support but not create matters, consistent with ClientPolicy's write restriction.",
    },
    {
      title: "Duplicate reference_number in the same organization",
      trigger: "Matter uniqueness validation (scope: :organization_id), backed by a matching unique index",
      httpStatus: 422,
      code: "validation_error",
      explanation: "Same validation-plus-index pattern as Client#reference_number -- see the Create Client lesson.",
    },
  ],
  challenge: {
    title: "Trace what changes if Matter creation loses its transaction",
    instructions:
      "Temporarily remove the ActiveRecord::Base.transaction wrapper from Matters::Create (keep both create! calls). Write a " +
      "service spec that forces the MatterMembership#create! to fail (e.g. stub role assignment to something invalid) and " +
      "assert whether a Matter row is left behind. Then restore the transaction and confirm the same spec now proves zero " +
      "matters are persisted on failure.",
    relevantFiles: {
      backend: ["app/services/matters/create.rb", "spec/services/matters/create_spec.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/matters.js", "frontend/js/views/matter_detail.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/matters_controller.rb",
      "app/policies/matter_policy.rb",
      "app/services/matters/create.rb",
      "app/models/matter.rb",
      "app/models/matter_membership.rb",
      "app/serializers/matter_serializer.rb",
      "spec/requests/api/v1/matters_spec.rb",
      "spec/services/matters/create_spec.rb",
    ],
  },
  debugScenario: {
    title: "Listing matters generated 101 SQL queries",
    bugDescription:
      "This is a simulated regression, not a bug present in the current code: imagine `.includes(:client)` were removed from " +
      "MattersController#index. A page listing 100 matters would trigger 1 query for the matters, plus 1 additional query per " +
      "matter to lazily load its client when MatterSerializer isn't even asked for it -- wait, check the serializer first.",
    observedBehavior: "GET /api/v1/matters logs 101 SQL SELECTs for a 100-row page instead of 1 or 2.",
    expectedBehavior: "A constant, small number of queries regardless of how many matters are on the page.",
    relevantFiles: ["app/controllers/api/v1/matters_controller.rb", "app/serializers/matter_serializer.rb"],
    hints: [
      "Does MatterSerializer actually read matter.client, or just matter.client_id?",
      "`includes` only prevents N+1 for associations the code actually touches later -- an unused `.includes` is dead weight, and a missing one on a *used* association is the real N+1.",
      "Check what MattersController#index currently does: `policy_scope(Matter).includes(:client)`. Is :client actually read anywhere downstream?",
    ],
    investigationSteps: [
      "Turn on SQL logging (or use ActiveSupport::Notifications on sql.active_record) and hit GET /api/v1/matters with 100 seeded matters.",
      "Count SELECT ... FROM clients statements. If there's one per row, something downstream is lazily loading matter.client per matter.",
      "Check MatterSerializer#attributes -- does it call record.client, or only record.client_id (which needs no join/association load at all, since client_id is a plain column on matters)?",
    ],
    explanation:
      "In the real code, MatterSerializer only ever reads `record.client_id.to_s` -- never `record.client`. That means " +
      "`.includes(:client)` in MattersController#index is actually *not* preventing an N+1 today, because there's no N+1 to " +
      "prevent: client_id is a plain column on the matters table itself, no association load needed. The N+1 this scenario " +
      "describes would appear if the serializer were changed to expose a nested client object (e.g. `client: {name: ...}`) " +
      "without a matching `.includes(:client)` -- that's the change that would actually turn one query into 101.",
    exampleFix:
      "# If MatterSerializer started exposing client details:\n" +
      "def attributes\n  { ..., client: { id: record.client_id.to_s, name: record.client.name } }\nend\n\n" +
      "# The controller's existing `.includes(:client)` is what would then prevent the N+1 --\n" +
      "# it's already there, which is exactly why this scenario is simulated rather than reproducible today.",
  },
};
