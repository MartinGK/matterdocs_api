export const lesson = {
  id: "add_matter_member",
  title: "Adding a Matter member",
  description: "A join model with its own role enum, its own Pundit policy, and a cross-organization business rule that a database index alone can't express.",
  actionType: "add_matter_member",
  difficulty: "intermediate",
  topics: ["join-models", "enums", "pundit-policies", "policy-scopes", "unique-constraints"],
  request: {
    method: "POST",
    endpoint: "/api/v1/matters/:matter_id/members",
    parameters: ["user_id", "role"],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "POST /api/v1/matters/:matter_id/members", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::MatterMembershipsController#create", file: "app/controllers/api/v1/matter_memberships_controller.rb" },
    { type: "params", label: "permitted_role! validates role against MatterMembership.roles before anything else runs", file: "app/controllers/api/v1/matter_memberships_controller.rb" },
    { type: "policy", label: "MatterMembershipPolicy#create? -- matter role owner, or org admin", file: "app/policies/matter_membership_policy.rb" },
    { type: "service", label: "Matters::AddMember.call", file: "app/services/matters/add_member.rb" },
    { type: "transaction", label: "ActiveRecord::Base.transaction" },
    { type: "model", label: "MatterMembership -- validates the user belongs to the matter's organization", file: "app/models/matter_membership.rb" },
    { type: "constraint", label: "Unique index on (matter_id, user_id) -- one membership per user per matter, enforced at the DB layer" },
    { type: "side_effect", label: "AuditEvent(\"matter.member_added\") recorded", file: "app/services/audit_events/record.rb" },
    { type: "serializer", label: "MatterMembershipSerializer", file: "app/serializers/matter_membership_serializer.rb" },
    { type: "response", label: "HTTP 201 Created, {data: membership}" },
  ],
  predictionQuestion: {
    id: "member-predict",
    prompt: "What stops you from adding a user from a completely different organization as a matter member?",
    keyPoints: [
      "MatterMembership has a model validation checking user.organizations.exists?(id: matter.organization_id).",
      "This is a cross-model business rule that a simple presence/uniqueness validation can't express -- it's a custom validate method.",
      "No database constraint enforces this directly (it would need a check spanning two other tables), so the model validation is the real guard here, not a redundant one.",
    ],
    modelAnswer:
      "MatterMembership#user_belongs_to_matters_organization, a custom `validate`, checks `user.organizations.exists?(id: matter.organization_id)` " +
      "and adds an error if the target user isn't actually a member of the matter's organization. Unlike the reference_number " +
      "uniqueness rule, there's no equivalent database constraint for this -- expressing \"this user must belong to this " +
      "matter's organization\" at the SQL level would need a check spanning matter_memberships, matters, and memberships " +
      "together, which a CHECK constraint can't reference. This is a case where the model validation is the primary defense, " +
      "not a UX nicety layered over a DB guarantee.",
  },
  interviewQuestions: [
    {
      id: "member-q1",
      kind: "free_text",
      prompt: "Why does this app use a real join model (MatterMembership) instead of has_and_belongs_to_many between Matter and User?",
      keyPoints: [
        "habtm has no room for extra attributes on the relationship itself -- and this relationship has one: role.",
        "MatterMembership is a full model: it has its own validations, its own Pundit policy, and its own audit trail entries.",
        "has_many :through (Matter has_many :members, through: :matter_memberships) gets the same convenient `matter.members` reader habtm offers, without giving up any of the above.",
      ],
      modelAnswer:
        "habtm models a plain many-to-many relationship with no room for extra data on the join itself. This relationship isn't " +
        "plain -- every membership carries a role (viewer/editor/owner) that has to be validated, changed independently of " +
        "adding/removing the membership, and authorized on its own (MatterMembershipPolicy#update? for a role change). " +
        "MatterMembership is a full ActiveRecord model with its own validations, its own policy, and its own id for audit " +
        "purposes -- `has_many :members, through: :matter_memberships, source: :user` on Matter gives back the same convenient " +
        "`matter.members` array habtm would, without sacrificing any of that.",
      topics: ["join-models"],
    },
    {
      id: "member-q2",
      kind: "mcq",
      prompt: "Where does the \"a matter member's user must belong to the matter's organization\" rule live, and why there?",
      options: [
        "In the controller, as an explicit if-check before calling the service",
        "In MatterMembershipPolicy#create?",
        "As a custom validate method on MatterMembership itself, so it's enforced no matter which code path creates one",
        "It isn't enforced anywhere; it relies on the UI not offering cross-org users",
      ],
      correctIndex: 2,
      topics: ["join-models"],
      explanation:
        "It's a model validation (user_belongs_to_matters_organization), not a policy or controller check. Policies answer " +
        "\"is this actor allowed to do this\"; this rule is about the *data's own consistency* -- a MatterMembership record " +
        "linking a matter and a user from different organizations would be invalid regardless of who created it or how (API, " +
        "console, a future admin tool, a seed script). Putting it on the model is what makes it impossible to construct an " +
        "invalid record through any path, not just the one HTTP endpoint that exists today.",
    },
    {
      id: "member-q3",
      kind: "free_text",
      prompt: "The model validation already prevents duplicate (matter_id, user_id) pairs indirectly through application logic paths. Why is the unique database index still required?",
      keyPoints: [
        "Same TOCTOU race as the Client uniqueness discussion: two concurrent add-member requests can both pass the validation's SELECT before either commits.",
        "Without the DB index, a race could produce two MatterMembership rows for the same user on the same matter -- ambiguous role, and MatterMembershipPolicy checks would be looking at whichever row is returned first.",
        "The index is what makes \"one membership per user per matter\" an actual invariant, not just a usual case.",
      ],
      modelAnswer:
        "validates :user_id, uniqueness: { scope: :matter_id } has the same race window as any Rails uniqueness validation: " +
        "it's a SELECT-then-INSERT, not atomic. Two concurrent \"add this user as a member\" requests (plausible if two admins " +
        "act at the same time, or a client retries a slow request) could both pass the validation before either commits. The " +
        "database's unique index on (matter_id, user_id) is what actually makes duplicates impossible -- the second INSERT " +
        "fails at the database regardless of timing, which matters here because a duplicate membership would make \"what role " +
        "does this user have on this matter\" genuinely ambiguous.",
      topics: ["unique-constraints"],
    },
    {
      id: "member-q4",
      kind: "mcq",
      prompt: "How do organization roles (admin/lawyer/assistant, on Membership) differ from matter roles (viewer/editor/owner, on MatterMembership)?",
      options: [
        "They're the same concept with different names",
        "Organization roles are per-organization and mostly gate write access to org-wide resources (clients) and admin-only views (global audit log); matter roles are per-matter-per-user and gate what you can do on that one specific matter",
        "Matter roles override organization roles entirely",
        "Organization roles are deprecated in favor of matter roles",
      ],
      correctIndex: 1,
      topics: ["enums", "pundit-policies"],
      explanation:
        "They're two independent axes. An org admin can act on *any* matter in the organization regardless of having an " +
        "explicit MatterMembership (see ApplicationPolicy#matter_role_at_least?'s `return true if organization_admin?` short " +
        "circuit) -- but a lawyer or assistant's ability on any *specific* matter comes entirely from whether they have a " +
        "MatterMembership on it, and at what role. A lawyer with no membership on Matter X can't see Matter X at all, despite " +
        "their org role.",
    },
  ],
  explanations: [
    {
      title: "Why is checking the role permitted_role! before authorize, rather than after?",
      body:
        "MatterMembershipsController#create calls permitted_role! (which raises ActiveRecord::RecordInvalid for an unrecognized " +
        "role string) before it even looks up the target user or calls authorize. An invalid role is a client-input problem, " +
        "independent of who's asking or who the target is -- there's no reason to spend a User.find or an authorization check " +
        "on a request that's malformed regardless of the answer to either.",
      alternative:
        "The order could be reversed (authorize first, validate role second) -- Pundit doesn't require a particular sequence. " +
        "This codebase's ordering is a minor efficiency/clarity choice (fail fast on cheap, request-shape problems before " +
        "spending a query or an authorization decision), not a security requirement either way.",
      whatCouldGoWrong:
        "If permitted_role! didn't exist and an unrecognized role string reached `@matter.matter_memberships.new(role: role)` " +
        "directly, Rails' enum would raise ArgumentError (an unhandled 500) rather than a clean 422 -- permitted_role! converts " +
        "that into the same validation_error shape as every other bad-input case.",
    },
  ],
  failureScenarios: [
    {
      title: "Unrecognized role string",
      trigger: "permitted_role! -- role not in MatterMembership.roles",
      httpStatus: 422,
      code: "validation_error",
      explanation: "Converted to a clean validation error before any user lookup or authorization runs.",
    },
    {
      title: "Actor is not a matter owner or org admin",
      trigger: "MatterMembershipPolicy#create? -- matter_role_at_least?(matter, :owner) is false",
      httpStatus: 403,
      code: "forbidden",
      explanation: "Only owners (or org admins) may add members -- editors and viewers cannot.",
    },
    {
      title: "Target user belongs to a different organization",
      trigger: "MatterMembership's user_belongs_to_matters_organization validation",
      httpStatus: 422,
      code: "validation_error",
      explanation: "See the prediction question -- this is a model validation with no direct DB-level equivalent.",
    },
    {
      title: "User is already a member of this matter",
      trigger: "uniqueness validation on (matter_id, user_id), backed by a unique index",
      httpStatus: 422,
      code: "validation_error",
      explanation: "Use PATCH /matters/:matter_id/members/:id to change an existing member's role instead.",
    },
  ],
  challenge: {
    title: "Prevent the final Matter owner from being removed",
    instructions:
      "Nothing today stops DELETE /matters/:matter_id/members/:id from removing a matter's only owner, leaving it in the same " +
      "\"unmanageable except by an org admin\" state Matters::Create's transaction was designed to prevent. Add a guard (model " +
      "validation via before_destroy, or a policy check, or a service-level check in a new Matters::RemoveMember) that rejects " +
      "removing the last owner membership on a matter. Write a request spec proving it.",
    relevantFiles: {
      backend: [
        "app/controllers/api/v1/matter_memberships_controller.rb",
        "app/policies/matter_membership_policy.rb",
        "app/models/matter_membership.rb",
      ],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/matter_members.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/matter_memberships_controller.rb",
      "app/policies/matter_membership_policy.rb",
      "app/services/matters/add_member.rb",
      "app/models/matter_membership.rb",
      "app/serializers/matter_membership_serializer.rb",
      "spec/requests/api/v1/matter_memberships_spec.rb",
    ],
  },
};
