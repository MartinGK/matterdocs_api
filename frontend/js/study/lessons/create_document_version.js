const CONCURRENCY_WITHOUT_LOCK = [
  "Without locking",
  "",
  "Request A reads current version: 3",
  "Request B reads current version: 3",
  "Request A creates version 4",
  "Request B creates version 4",
  "Conflict -- or worse, a silently overwritten current_version pointer",
].join("\n");

const CONCURRENCY_WITH_LOCK = [
  "With locking",
  "",
  "Request A locks the document row (SELECT ... FOR UPDATE)",
  "Request A creates version 4",
  "Request A commits, releasing the lock",
  "Request B, which was blocked waiting for the lock, now acquires it",
  "Request B reads current version: 4 (A's committed write, not stale data)",
  "Request B creates version 5",
].join("\n");

export const lesson = {
  id: "create_document_version",
  title: "Creating a document version",
  description:
    "The most concurrency-critical write in the whole app: two requests can legitimately race to add \"the next version\" of the same document. This lesson is the deepest one on purpose.",
  actionType: "create_document_version",
  difficulty: "advanced",
  topics: ["transactions", "pessimistic-locking", "race-conditions", "immutability", "background-jobs", "checkout-rules"],
  request: {
    method: "POST",
    endpoint: "/api/v1/documents/:document_id/versions",
    parameters: ["file", "notes"],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "POST /api/v1/documents/:document_id/versions", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::DocumentVersionsController#create", file: "app/controllers/api/v1/document_versions_controller.rb" },
    { type: "policy", label: "DocumentVersionPolicy#create? -- matter role editor+ (checkout ownership is NOT checked here)", file: "app/policies/document_version_policy.rb" },
    { type: "service", label: "Documents::InspectUpload.call -- sniffs real content type, computes SHA-256, checked before any lock is taken", file: "app/services/documents/inspect_upload.rb" },
    { type: "transaction", label: "Document.transaction" },
    { type: "lock", label: "Document.lock.find(document.id) -- SELECT ... FOR UPDATE, blocks any concurrent version create on this same document", file: "app/services/documents/create_version.rb" },
    { type: "domain_rule", label: "Matter must be open (Matter#accepting_documents?)", file: "app/models/matter.rb" },
    { type: "domain_rule", label: "Checkout rule, checked under the lock: unchecked-out, or checked out by this actor", file: "app/services/documents/create_version.rb" },
    { type: "model", label: "next_number = current max version_number + 1, read under the lock -- never stale", file: "app/services/documents/create_version.rb" },
    { type: "model", label: "DocumentVersion created; file attached", file: "app/models/document_version.rb" },
    { type: "model", label: "Document#current_version repointed to the new version", file: "app/models/document.rb" },
    { type: "side_effect", label: "AuditEvent(\"document.version_created\") recorded, inside the locked transaction", file: "app/services/audit_events/record.rb" },
    { type: "job", label: "DocumentVersions::ProcessFileJob.perform_later, enqueued only after the transaction commits", file: "app/jobs/document_versions/process_file_job.rb" },
    { type: "serializer", label: "DocumentVersionSerializer", file: "app/serializers/document_version_serializer.rb" },
    { type: "response", label: "HTTP 201 Created, {data: version}" },
  ],
  concurrencyVisual: {
    withoutLocking: CONCURRENCY_WITHOUT_LOCK,
    withLocking: CONCURRENCY_WITH_LOCK,
  },
  predictionQuestion: {
    id: "version-predict",
    prompt:
      "Two tabs open the same document and both upload \"a new version\" within the same second. What actually happens on the server, in what order?",
    keyPoints: [
      "Both requests reach Document.transaction and both try Document.lock.find -- one gets the lock first, arbitrarily.",
      "The second request blocks (waits) at that line until the first transaction commits or rolls back -- it does not error, and does not proceed with stale data.",
      "Once unblocked, the second request re-reads current state (including version_number) under its own lock, so it computes the *correct* next number, not a stale one.",
      "Both succeed, sequentially, as version N+1 and N+2 -- never as two copies of the same version number.",
    ],
    modelAnswer:
      "Both requests independently reach `Document.lock.find(@document.id)` inside their own `Document.transaction` block. " +
      "PostgreSQL grants the row lock (SELECT ... FOR UPDATE) to whichever transaction gets there first; the second request's " +
      "query simply blocks -- it doesn't error, doesn't see partial data, and doesn't proceed -- until the first transaction " +
      "commits (or rolls back) and releases the lock. Only then does the second request's `Document.lock.find` return, and " +
      "at that point it reads the *post-commit* state, including the version_number the first request just wrote. So the " +
      "next_number calculation (`document_versions.maximum(:version_number) + 1`) is always computed from fresh data, never a " +
      "stale read from before the first request committed. The two uploads become versions N+1 and N+2, deterministically, " +
      "just serialized rather than truly concurrent for this one document.",
  },
  interviewQuestions: [
    {
      id: "version-q1",
      kind: "free_text",
      prompt: "Why is pessimistic locking needed here specifically, when most of this app's writes don't use it?",
      keyPoints: [
        "Version creation both reads shared mutable state (the current max version number) and writes non-idempotent side effects (file attachment, audit event) based on that read.",
        "A plain uniqueness validation/index alone would only catch the collision after the fact, leaving one request to fail with a confusing constraint error instead of computing the correct next number.",
        "Most other writes in this app (e.g. creating a Client) don't read shared mutable state to decide what to write -- there's nothing to race on.",
      ],
      modelAnswer:
        "Version creation isn't a simple insert -- it first has to compute \"what's the next version number\" by reading " +
        "existing state, then perform several non-idempotent side effects (attaching a file, writing an audit event) based on " +
        "that read. That read-then-write-based-on-the-read pattern is exactly what a race condition needs: two transactions " +
        "can both read the same \"current max is 3\" before either commits their \"create version 4\" write. A unique index on " +
        "(document_id, version_number) would eventually catch the resulting duplicate, but only for whichever request commits " +
        "second -- that request gets a confusing database constraint error instead of transparently becoming version 5. Locking " +
        "the Document row for the duration of the transaction (`Document.lock.find`) means the second request never gets to " +
        "read stale data in the first place -- it waits, then reads correctly.",
      topics: ["pessimistic-locking", "race-conditions"],
    },
    {
      id: "version-q2",
      kind: "mcq",
      prompt: "Does the unique index on (document_id, version_number) make the pessimistic lock unnecessary?",
      options: [
        "Yes, the unique index alone fully prevents the race",
        "No -- the index only prevents the invalid *end state* (two rows with the same number); the lock is what prevents the race from happening at all and lets the second request still succeed cleanly, as the next correct number, instead of failing",
        "Yes, because Rails validations already prevent duplicates before the index is even reached",
        "No -- the index and the lock do the same job and one of them is redundant",
      ],
      correctIndex: 1,
      topics: ["pessimistic-locking", "race-conditions"],
      explanation:
        "The unique index is a real, valuable safety net -- if the lock were ever missing or buggy, it would stop a duplicate " +
        "version_number from ever being *persisted*. But by itself it doesn't produce good behavior: without the lock, the " +
        "second of two racing requests would hit a raw uniqueness constraint violation (an ugly 500, or a generic 422 with no " +
        "useful next step) instead of gracefully becoming the *next* version. The lock is what turns \"two requests racing\" " +
        "into \"two requests serialized, both succeeding, correctly numbered\" -- a strictly better outcome than the index alone " +
        "can provide.",
    },
    {
      id: "version-q3",
      kind: "free_text",
      prompt: "What happens if one step inside Documents::CreateVersion's transaction fails -- say, AuditEvents::Record.call raises?",
      keyPoints: [
        "The whole transaction rolls back: the DocumentVersion row, the Document#current_version update, all of it.",
        "The row lock is released as part of the rollback, unblocking anyone waiting on it.",
        "Because the ProcessFileJob is enqueued with perform_later *after* the transaction block (not inside it), it's never enqueued for a version that got rolled back.",
        "The already-attached file's ActiveStorage blob would still exist as an orphan, since attaching a blob isn't itself wrapped by the SQL rollback in the same way -- a nuance worth knowing.",
      ],
      modelAnswer:
        "Everything inside the `Document.transaction do ... end` block rolls back together -- the DocumentVersion row never " +
        "persists, and Document#current_version is never actually updated, even though `locked_document.update!(current_version: version)` " +
        "ran earlier in program order. The row lock is released as part of the rollback, so any other request blocked waiting " +
        "for it can proceed immediately. Because `DocumentVersions::ProcessFileJob.perform_later(version.id)` is called *after* " +
        "the transaction block closes (not inside it), a rollback here also means the job never gets enqueued for a version id " +
        "that doesn't exist. One subtlety worth knowing: `version.file.attach(...)` inside the block creates real " +
        "ActiveStorage::Blob/Attachment rows and may upload real bytes to the storage service -- Active Storage attachments " +
        "aren't automatically undone by an ActiveRecord transaction rollback the same way a plain INSERT is, so a failure here " +
        "can in principle leave an orphaned blob even though the DocumentVersion row itself is correctly rolled back.",
      topics: ["transactions"],
    },
    {
      id: "version-q4",
      kind: "mcq",
      prompt: "Why are DocumentVersion records immutable (version_number, document_id, created_by_id, notes can't be changed after creation)?",
      options: [
        "For performance -- immutable rows are cheaper to index",
        "A version is meant to be a permanent, trustworthy historical record -- \"what did this file look like at version 3\" must always mean the same thing, for audit and legal-record-keeping reasons central to this domain",
        "Rails requires has_one_attached models to be immutable",
        "It's arbitrary; the constraint could be removed with no consequence",
      ],
      correctIndex: 1,
      topics: ["immutability"],
      explanation:
        "This is a document *management* system for legal matters -- the entire point of a version history is that it's a " +
        "trustworthy record of what existed at a point in time. DocumentVersion#prevent_immutable_attribute_changes " +
        "(a before_update callback) explicitly allows updating checksum/file_size/content_type (fields ProcessFileJob " +
        "legitimately recomputes) while raising ActiveRecord::ReadOnlyRecord for anything else -- version_number, document_id, " +
        "created_by_id, or notes can never be silently rewritten after the fact.",
    },
    {
      id: "version-q5",
      kind: "free_text",
      prompt: "What's the difference between optimistic and pessimistic locking, and why did this app choose pessimistic here?",
      keyPoints: [
        "Optimistic locking (Rails' lock_version column) lets both transactions proceed and only fails the second one's write at commit time if the row changed underneath it -- the caller must then retry.",
        "Pessimistic locking (SELECT ... FOR UPDATE) makes the second transaction wait upfront, before doing any work at all.",
        "This workflow does non-idempotent side effects (file attach, audit write) that shouldn't be blindly retried -- optimistic locking's \"retry on conflict\" model doesn't fit well here.",
        "Pessimistic locking's cost is throughput (concurrent requests on the *same* document serialize); that's an acceptable trade-off since two people editing the exact same document at the exact same moment is rare and brief.",
      ],
      modelAnswer:
        "Optimistic locking (Rails' built-in `lock_version` column) lets both transactions run concurrently and only detects " +
        "the conflict when the second one tries to commit its write -- if the row changed since it was read, ActiveRecord " +
        "raises StaleObjectError and the caller has to decide how to retry, typically by re-reading and redoing the whole " +
        "operation. Pessimistic locking (`SELECT ... FOR UPDATE`, this app's `Document.lock.find`) instead makes the second " +
        "transaction *wait* before it does any work, so there's never a wasted attempt to retry. This workflow does several " +
        "non-idempotent side effects -- attaching a file, writing an audit event -- that would be awkward and risky to blindly " +
        "redo on an optimistic-locking retry (did the first attempt's file attach actually happen or not?). Pessimistic " +
        "locking avoids that question entirely, at the cost of the second request simply waiting a little -- an acceptable " +
        "trade for how rarely two people upload a version of the exact same document in the exact same instant.",
      topics: ["pessimistic-locking", "race-conditions"],
    },
    {
      id: "version-q6",
      kind: "free_text",
      prompt: "What isolation problems could occur here without the transaction at all (forget locking -- imagine no transaction wrapping any of this)?",
      keyPoints: [
        "A partial write becomes visible to other readers: e.g. the DocumentVersion row exists but Document#current_version hasn't been updated yet, so GET /documents/:id briefly reports the old current version even though a newer one already exists.",
        "A later step failing (audit event) would leave the DocumentVersion and current_version changes permanently persisted with no way to roll them back -- an inconsistent, un-undoable partial state.",
        "This is exactly what ACID atomicity is for: all of these writes are one logical unit of work, and should never be observable half-done.",
      ],
      modelAnswer:
        "Without a transaction, each write (create the DocumentVersion, update Document#current_version, insert the " +
        "AuditEvent) commits independently and becomes visible to other connections immediately. A reader could observe the " +
        "DocumentVersion row before Document#current_version has been repointed to it -- a real, if brief, inconsistent state. " +
        "Worse, if the audit-event insert then failed, there'd be no way to undo the two writes that already committed; you'd " +
        "be left with a permanently inconsistent database with no single rollback able to fix it. Wrapping the whole thing in " +
        "`Document.transaction do ... end` is what makes all of it one atomic unit -- either every write lands, or none do.",
      topics: ["transactions"],
    },
  ],
  sqlExamples: [
    {
      title: "Acquiring the row lock",
      sql: 'SELECT "documents".* FROM "documents"\nWHERE "documents"."id" = 88\nLIMIT 1\nFOR UPDATE;',
      why: "FOR UPDATE is what Document.lock.find adds -- it's a normal SELECT plus a row-level exclusive lock held for the rest of the transaction. Any other transaction's own FOR UPDATE on the same row blocks here until this one commits or rolls back.",
      index: "Primary key lookup -- always an index scan.",
      partOfTransaction: true,
      nPlusOneRisk: false,
    },
    {
      title: "Computing the next version number",
      sql: 'SELECT MAX("document_versions"."version_number") FROM "document_versions"\nWHERE "document_versions"."document_id" = 88;',
      why: "Only ever safe to trust because it runs after the row lock above is held -- a concurrent transaction attempting the same document_id is blocked, not racing this read.",
      index: "index_document_versions_on_document_id supports this aggregate directly.",
      partOfTransaction: true,
      nPlusOneRisk: false,
    },
    {
      title: "Inserting the new version",
      sql: 'INSERT INTO "document_versions" ("document_id", "version_number", "checksum", ...)\nVALUES (88, 5, \'ab12...\', ...)\nRETURNING "id";',
      why: "The unique index on (document_id, version_number) is the last-resort guarantee if the locking logic above were ever wrong -- see this lesson's debug scenario.",
      index: "index_document_versions_on_document_id_and_version_number (unique).",
      partOfTransaction: true,
      nPlusOneRisk: false,
    },
  ],
  explanations: [
    {
      title: "Why is checkout ownership checked inside the locked transaction, not in DocumentVersionPolicy?",
      body:
        "DocumentVersionPolicy's own comment explains this directly: checking checkout ownership in the policy would race " +
        "against a concurrent checkout happening between the policy check and the actual write. By checking it inside " +
        "Documents::CreateVersion, under the same row lock used for version numbering, the checkout state that's checked is " +
        "guaranteed current at the instant the version is actually created -- not a moment earlier.",
      alternative:
        "The naive alternative -- authorize checkout ownership in the Pundit policy, before the service even runs -- would " +
        "work correctly the overwhelming majority of the time, and is a completely reasonable pattern for rules that don't " +
        "interact with the same concurrency-sensitive resource. It's specifically wrong *here* because checkout state and " +
        "version numbering both hinge on the same row, at the same moment, under the same lock.",
      whatCouldGoWrong:
        "If checkout ownership were checked in the policy instead: user A checks out the document, user B's create-version " +
        "request passes the (now-stale) policy check because at that instant the document *was* checked out by A and B isn't " +
        "A -- wait, actually the realistic failure is the reverse: between the policy check finding the document unchecked-out " +
        "and the write happening, someone else checks it out, and the write proceeds anyway, silently violating the checkout " +
        "invariant the whole feature exists to enforce.",
    },
  ],
  failureScenarios: [
    {
      title: "Matter is closed or archived",
      trigger: "Matter#accepting_documents? is false, checked under the lock",
      httpStatus: 422,
      code: "matter_not_open",
      explanation: "Checked after the lock is acquired, so it reflects the matter's true current status, not a stale read.",
    },
    {
      title: "Document is checked out by someone else",
      trigger: "verify_checkout_rules! -- checked_out_by_id present and not the actor",
      httpStatus: 403,
      code: "not_checkout_owner",
      explanation: "See the explanation above on why this check lives inside the locked transaction, not the policy.",
    },
    {
      title: "Unsupported/oversized file",
      trigger: "Documents::InspectUpload, called before the lock is even acquired",
      httpStatus: 415,
      code: "unsupported_file_type",
      explanation: "Deliberately checked before opening the transaction -- a doomed upload never needs to acquire the lock at all.",
    },
  ],
  challenge: {
    title: "Remove the lock, reproduce the race, then restore it",
    instructions:
      "Temporarily remove `Document.lock` (use `Document.find` instead) in Documents::CreateVersion. Using two real threads " +
      "or database_cleaner-active_record's real-connection setup (see spec/services/documents/create_version_spec.rb for the " +
      "existing concurrency spec's pattern), fire two version-create calls at the same document simultaneously and observe " +
      "the failure mode -- a raw uniqueness constraint error, or worse. Then restore the lock and re-run the same spec to see " +
      "it pass cleanly with both versions correctly numbered.",
    relevantFiles: {
      backend: ["app/services/documents/create_version.rb", "spec/services/documents/create_version_spec.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/document_versions.js", "frontend/js/views/document_detail.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/document_versions_controller.rb",
      "app/policies/document_version_policy.rb",
      "app/services/documents/create_version.rb",
      "app/models/document_version.rb",
      "app/models/document.rb",
      "spec/services/documents/create_version_spec.rb",
    ],
  },
  debugScenario: {
    title: "Two concurrent requests generated the same document version number",
    bugDescription:
      "A bug report: two lawyers uploaded new versions of the same document within the same second. The document now has two " +
      "rows claiming to be \"version 4\".",
    observedBehavior: "document_versions table has two rows with document_id=X, version_number=4.",
    expectedBehavior: "Version numbers for a document must be unique and sequential -- this state should be impossible.",
    relevantFiles: ["app/services/documents/create_version.rb", "db/schema.rb"],
    hints: [
      "This state should be impossible given the unique index on (document_id, version_number) -- check whether that index actually exists in db/schema.rb for this table.",
      "If the index exists, look at how the next version_number is calculated. Is it read under a lock, or via a plain (unlocked) query?",
      "`document.document_versions.maximum(:version_number)` run without `Document.lock.find` first is a classic read-then-write race.",
    ],
    investigationSteps: [
      "Confirm the unique index exists (it does, in the real code: index_document_versions_on_document_id_and_version_number, unique: true) -- so how did two rows with the same number get persisted at all?",
      "Check whether Document.lock.find is actually being called, or whether it was changed to a plain Document.find at some point.",
      "Reproduce with two real concurrent connections (not two sequential requests) -- a sequential test won't show the race.",
    ],
    explanation:
      "Given the real unique index exists, this exact bug report (two persisted rows with the same number) shouldn't be " +
      "reproducible in the current code -- Documents::CreateVersion locks the Document row before reading the max version " +
      "number, so a second concurrent request blocks until the first commits, then reads the correct next number. This " +
      "scenario is what *would* happen if `Document.lock.find(@document.id)` were replaced with a plain `Document.find(@document.id)`: " +
      "both requests would read the same `maximum(:version_number)`, both compute the same next number, and the *second* " +
      "commit would fail with an unhandled ActiveRecord::RecordNotUnique (surfaced as a raw 500) instead of gracefully becoming " +
      "the next version -- it would never actually leave two persisted \"version 4\" rows (the index prevents that), but it " +
      "would leave one request failing ungracefully instead of succeeding as version 5.",
    exampleFix:
      "def call\n  ...\n  Document.transaction do\n    locked_document = Document.lock.find(@document.id) # not Document.find\n    ...\n    next_number = (locked_document.document_versions.maximum(:version_number) || 0) + 1\n    ...\n  end\nend",
  },
};
