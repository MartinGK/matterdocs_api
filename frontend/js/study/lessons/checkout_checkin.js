export const lesson = {
  id: "checkout_checkin",
  title: "Document checkout and check-in",
  description: "A small, explicit state machine (checked_out_by_id) protected by the same row-locking pattern as version creation -- and what this app deliberately doesn't handle yet.",
  actionType: "checkout_checkin",
  difficulty: "intermediate",
  topics: ["state-transitions", "pessimistic-locking", "idempotency", "domain-errors"],
  request: {
    method: "POST",
    endpoint: "/api/v1/documents/:id/check_out",
    parameters: [],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "POST /api/v1/documents/:id/check_out  (and DELETE the same path for check-in)", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::DocumentsController#check_out / #check_in", file: "app/controllers/api/v1/documents_controller.rb" },
    { type: "policy", label: "DocumentPolicy#check_out? / #check_in? -- matter role editor+", file: "app/policies/document_policy.rb" },
    { type: "service", label: "Documents::CheckOut.call / Documents::CheckIn.call", file: "app/services/documents/check_out.rb" },
    { type: "transaction", label: "Document.transaction" },
    { type: "lock", label: "Document.lock.find(document.id) -- same row-locking pattern as CreateVersion, for the same reason", file: "app/services/documents/check_out.rb" },
    { type: "domain_rule", label: "Check-out: reject if already checked out by anyone. Check-in: only the checkout owner, a matter owner, or an org admin may release it", file: "app/services/documents/check_out.rb" },
    { type: "side_effect", label: "AuditEvent(\"document.checked_out\" / \"document.checked_in\") recorded", file: "app/services/audit_events/record.rb" },
    { type: "response", label: "HTTP 200 OK, {data: document}" },
  ],
  predictionQuestion: {
    id: "checkout-predict",
    prompt: "Two users click \"Check out\" on the same document within the same second. What happens to the loser?",
    keyPoints: [
      "Same pessimistic-locking pattern as version creation: Document.lock.find serializes the two requests.",
      "The second request, once unblocked, reads checked_out_by_id as already set (by the first) and raises DocumentCheckedOutError -- a clean 409, not a silent overwrite.",
      "Without the lock, both could read checked_out_by_id as nil and both \"win\", with the second write silently overwriting the first.",
    ],
    modelAnswer:
      "Both requests hit `Document.lock.find(@document.id)` inside their own transaction; one gets the row lock first, " +
      "arbitrarily. The second blocks until the first commits. Once unblocked, the second request's own read of " +
      "`locked.checked_out_by_id` now reflects the first request's already-committed write -- it's present, so " +
      "Documents::CheckOut raises DocumentCheckedOutError, translated by ApplicationController into a 409 Conflict. Without the " +
      "lock, both requests could read `checked_out_by_id` as nil before either wrote, both would pass the check, and the " +
      "second UPDATE would silently overwrite the first -- exactly the same class of race as unlocked version creation, just " +
      "with a one-column state flag instead of a version number.",
  },
  interviewQuestions: [
    {
      id: "checkout-q1",
      kind: "free_text",
      prompt: "What happens today if a user checks out a document and then simply never checks it back in?",
      keyPoints: [
        "Nothing automatic -- checked_out_by_id/checked_out_at stay set indefinitely.",
        "No one else (aside from a matter owner or org admin explicitly forcing a check-in) can create a new version until it's released.",
        "This is a real, currently-unhandled gap -- see this lesson's practical challenge.",
      ],
      modelAnswer:
        "As implemented, nothing happens automatically -- there's no expiry, no background job scanning for stale checkouts. " +
        "checked_out_by_id and checked_out_at simply remain set until someone calls check-in. Documents::CheckIn.can_release? " +
        "already allows a matter owner or org admin to force-release someone else's checkout, which is the manual escape hatch " +
        "today; there's no automatic one.",
      topics: ["domain-errors"],
    },
    {
      id: "checkout-q2",
      kind: "mcq",
      prompt: "Who should be able to force-release (check in) a document someone else checked out?",
      options: [
        "Only the person who checked it out -- no one else, ever",
        "Any authenticated user",
        "The checkout owner themselves, or a matter owner, or an org admin -- exactly what Documents::CheckIn#can_release? implements today",
        "Only an org admin, never a matter owner",
      ],
      correctIndex: 2,
      topics: ["state-transitions"],
      explanation:
        "Documents::CheckIn#can_release? returns true for the checkout owner, for a matter owner (`document.matter.membership_for(@actor)&.owner?`), " +
        "or for an org admin -- covering both \"I'm done with it\" and \"this person is unavailable and someone with authority " +
        "over the matter needs to unblock the team.\"",
    },
    {
      id: "checkout-q3",
      kind: "free_text",
      prompt: "Should a repeated check-in request (calling it twice in a row) fail, or be idempotent?",
      keyPoints: [
        "As implemented today: the second call fails with DocumentNotCheckedOutError (422), it is NOT idempotent.",
        "There's a real argument either way -- idempotency is often desirable for a \"release\" action a client might retry after a network timeout.",
        "Making it idempotent would mean treating \"already checked in\" as a success (200/204) rather than an error, when the caller was the last person who held the checkout (or unconditionally).",
      ],
      modelAnswer:
        "As written, it's not idempotent: Documents::CheckIn explicitly raises DocumentNotCheckedOutError (422) if " +
        "`checked_out_by_id` is already nil, so calling check-in twice in a row fails the second time. There's a legitimate " +
        "design argument for making it idempotent instead -- if a client's first check-in request times out on the network but " +
        "actually succeeded server-side, a naive retry currently gets a confusing error instead of a clean \"already done\" " +
        "response. Making it idempotent would mean the second call, if the document is already checked in, returns success " +
        "(the current document state) rather than an error -- effectively treating \"desired end state already achieved\" as " +
        "success, a common idempotency pattern for release/cancel-style actions specifically (as opposed to create actions, " +
        "where a repeat usually should be rejected or should require an idempotency key).",
      topics: ["idempotency"],
    },
    {
      id: "checkout-q4",
      kind: "mcq",
      prompt: "Why does Documents::CheckOut use the same Document.lock.find pattern as Documents::CreateVersion, even though checkout doesn't involve computing a version number?",
      options: [
        "It's copy-pasted code with no real reason",
        "Because checkout has the same shape of problem: read shared mutable state (checked_out_by_id), then write based on that read -- any read-then-write on shared state needs the same protection, regardless of what the state represents",
        "Row locking is required by Rails for any update! call",
        "It's only needed because both methods happen to live in app/services/documents/",
      ],
      correctIndex: 1,
      topics: ["pessimistic-locking", "state-transitions"],
      explanation:
        "The specific data being protected differs (a version number vs. a checked_out_by_id flag), but the *shape* of the " +
        "race is identical: read current state, decide based on it, write. Any time two concurrent requests could both read " +
        "the same \"before\" state and both proceed to write, pessimistic locking on the shared row is the fix -- which is " +
        "exactly why this codebase reuses the identical `Document.transaction { Document.lock.find(...) }` pattern in both " +
        "services rather than inventing a new mechanism per feature.",
    },
  ],
  explanations: [
    {
      title: "Why is checkout a boolean-ish flag on Document (checked_out_by_id) rather than its own model/table?",
      body:
        "A document can only ever be checked out by at most one person at a time -- there's no history of \"who has this " +
        "checked out\" to preserve as its own append-only record (the audit trail already covers the history via " +
        "\"document.checked_out\"/\"document.checked_in\" events). A single nullable foreign key on Document captures the " +
        "current-state question (\"is it checked out, and by whom, right now\") directly, with the lock/transaction pattern " +
        "providing the concurrency safety a separate table wouldn't add anything to.",
      alternative:
        "A dedicated DocumentCheckout model (with started_at/ended_at) would give you a queryable history of every checkout " +
        "ever, independent of the audit log -- useful if checkout duration/frequency ever became a reporting need. This app " +
        "keeps that history in AuditEvent instead (general-purpose, already exists for every other action) rather than adding " +
        "a parallel, checkout-specific history table for what both would already partially cover.",
      whatCouldGoWrong:
        "The boolean-flag approach's real limitation is exactly the \"abandoned checkout\" gap this lesson's challenge " +
        "addresses -- there's no natural place to store \"how long has this been checked out\" beyond `checked_out_at`, which " +
        "does exist and is exactly what an expiry job would query against.",
    },
  ],
  failureScenarios: [
    {
      title: "Already checked out by someone else",
      trigger: "Documents::CheckOut -- checked_out_by_id already present",
      httpStatus: 409,
      code: "document_checked_out",
      explanation: "409 Conflict -- the request is well-formed and the actor is authorized, but the resource's current state makes it impossible right now.",
    },
    {
      title: "Check-in when not checked out",
      trigger: "Documents::CheckIn -- checked_out_by_id already nil",
      httpStatus: 422,
      code: "document_not_checked_out",
      explanation: "See the idempotency discussion above -- this is a design choice, not an inevitability.",
    },
    {
      title: "Check-in attempted by someone who isn't the owner, a matter owner, or an org admin",
      trigger: "Documents::CheckIn#can_release? returns false",
      httpStatus: 403,
      code: "not_checkout_owner",
      explanation: "The same error code create_version's checkout-conflict uses, for the same underlying rule.",
    },
  ],
  challenge: {
    title: "Implement expiration for abandoned checkouts",
    instructions:
      "Add a policy (e.g. auto-release after 24 hours of no activity) using the existing checked_out_at timestamp. Options to " +
      "consider: a scheduled job that force-releases stale checkouts (reusing Documents::CheckIn's own logic), or a lazy check " +
      "inside Documents::CreateVersion/CheckOut that treats a sufficiently old checkout as already released. Write a spec " +
      "covering both \"still within the window\" (blocked) and \"past the window\" (auto-released) cases.",
    relevantFiles: {
      backend: ["app/services/documents/check_out.rb", "app/services/documents/check_in.rb", "app/models/document.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/document_detail.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/documents_controller.rb",
      "app/policies/document_policy.rb",
      "app/services/documents/check_out.rb",
      "app/services/documents/check_in.rb",
      "spec/services/documents/check_out_spec.rb",
      "spec/services/documents/check_in_spec.rb",
    ],
  },
};
