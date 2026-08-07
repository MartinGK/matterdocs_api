export const lesson = {
  id: "search_documents",
  title: "Searching documents",
  description: "Composable Active Record relations, why includes and joins solve different problems, and how a LIKE query stays safe from SQL injection.",
  actionType: "search_documents",
  difficulty: "intermediate",
  topics: ["active-record-relations", "n-plus-one", "sql-injection", "pagination", "database-indexes"],
  request: {
    method: "GET",
    endpoint: "/api/v1/documents/search",
    parameters: ["q", "client_id", "matter_id", "document_type", "created_by_id", "content_type", "created_from", "created_to", "sort", "page"],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "GET /api/v1/documents/search", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::DocumentsController#search", file: "app/controllers/api/v1/documents_controller.rb" },
    { type: "policy_scope", label: "policy_scope(Document.kept) -- tenant + matter-membership scoping applied before any filter", file: "app/policies/document_policy.rb" },
    { type: "query", label: "joins(matter: :client) -- needed because filters/ILIKE reach into matters.name and clients.name", file: "app/controllers/api/v1/documents_controller.rb" },
    { type: "query", label: "includes(:current_version, :created_by) -- avoids N+1 when DocumentSerializer reads those associations", file: "app/controllers/api/v1/documents_controller.rb" },
    { type: "query", label: "ILIKE filters built with Document.sanitize_sql_like(params[:q])", file: "app/controllers/api/v1/documents_controller.rb" },
    { type: "pagination", label: "Pagy paginates the fully-composed relation -- nothing has executed against the DB yet at this point" },
    { type: "serializer", label: "DocumentSerializer (collection)", file: "app/serializers/document_serializer.rb" },
    { type: "response", label: "HTTP 200 OK, {data: [...], meta: {page, pages, count}}" },
  ],
  predictionQuestion: {
    id: "search-predict",
    prompt: "The search action chains policy_scope, joins, several conditional .where calls, and includes before ever calling pagy(). How many SQL queries actually run before that point?",
    keyPoints: [
      "Zero. ActiveRecord::Relation is lazy -- every .where/.joins/.includes call returns a new, still-unexecuted Relation.",
      "SQL only runs when the relation is finally iterated/counted -- which pagy() does internally (one COUNT, one SELECT with LIMIT/OFFSET).",
      "This laziness is exactly what makes composing filters conditionally (only if params[:x].present?) cheap and safe.",
    ],
    modelAnswer:
      "Zero queries run during that whole chain. Every ActiveRecord::Relation method (`.joins`, `.where`, `.includes`) returns " +
      "a new Relation object describing more SQL, without executing anything -- this is what \"lazy\" means here. " +
      "DocumentsController#apply_search_filters can call `.where` conditionally, once per present param, with no query cost for " +
      "skipped filters. SQL only actually executes once something forces evaluation -- in this action, that's inside `pagy(documents)`, " +
      "which runs a COUNT query (for total pages) and then the real SELECT with LIMIT/OFFSET once the page of records is " +
      "actually needed by render_collection.",
  },
  interviewQuestions: [
    {
      id: "search-q1",
      kind: "free_text",
      prompt: "What's the difference between joins, includes, and preload in Active Record?",
      keyPoints: [
        "joins does an SQL INNER JOIN and lets you filter/order/select on the joined table's columns, but doesn't load the associated objects into memory as usable Ruby objects by default.",
        "preload runs a separate query per association (like this app avoiding N+1 elsewhere) and never joins in SQL -- can't be used to filter on the association's columns.",
        "includes is Rails choosing between preload's strategy and a joined/eager-load strategy automatically, based on whether you also reference the association in a `.where`/`.order` on it.",
        "This action uses .joins(matter: :client) AND .includes(:current_version, :created_by) together -- for two different reasons.",
      ],
      modelAnswer:
        "`joins` performs a real SQL INNER JOIN and is for *filtering/ordering* on another table's columns -- it does not, by " +
        "itself, give you loaded association objects to call in Ruby (record.matter would still trigger a separate query unless " +
        "something else preloaded it). `preload` runs one additional query per association, entirely separately from the main " +
        "query -- you can't filter the main query by a preloaded association's columns, since it's not part of the same SQL " +
        "statement. `includes` is Rails picking one of those two strategies for you: if you also reference the included " +
        "association in a `.where`/`.order` clause, Rails switches to a single joined query (behaving like `joins` + eager " +
        "loading); otherwise it behaves like `preload`. This action actually uses both explicitly: `.joins(matter: :client)` " +
        "because the ILIKE filters need matters.name/clients.name in the WHERE clause, and separately `.includes(:current_version, :created_by)` " +
        "because DocumentSerializer reads those two associations per document and they aren't referenced in any `.where`.",
      topics: ["active-record-relations", "n-plus-one"],
    },
    {
      id: "search-q2",
      kind: "mcq",
      prompt: "What causes an N+1 query?",
      options: [
        "Running exactly N+1 unrelated queries on purpose for pagination",
        "Loading N parent records with one query, then triggering one additional query per record to load each one's association, because that association wasn't eager-loaded",
        "A single query that joins N+1 tables",
        "Running the same query N+1 times due to a retry loop",
      ],
      correctIndex: 1,
      topics: ["n-plus-one"],
      explanation:
        "Classic shape: `Document.all.each { |d| d.created_by.email }` runs 1 query for the documents, then triggers a " +
        "separate `SELECT * FROM users WHERE id = ?` for every single document in the loop, because `created_by` wasn't " +
        "preloaded -- N+1 total queries for N records. `.includes(:created_by)` (or `.preload`) collapses that second N into " +
        "one additional query.",
    },
    {
      id: "search-q3",
      kind: "free_text",
      prompt: "How does sanitize_sql_like help when building the search's ILIKE filter?",
      keyPoints: [
        "sanitize_sql_like escapes SQL LIKE/ILIKE's own special characters (% and _) inside the user's search term, so a search for \"50%\" or \"a_b\" doesn't get interpreted as a wildcard.",
        "It is not, by itself, protection against SQL injection -- that's handled separately by the query using a bound :term parameter (\"... ILIKE :term\", term: ...), not string interpolation.",
        "Both pieces are needed together: parameter binding stops SQL injection; sanitize_sql_like stops LIKE-syntax confusion.",
      ],
      modelAnswer:
        "sanitize_sql_like's job is narrower than it sounds: it escapes the two characters that mean something special inside " +
        "a SQL LIKE/ILIKE pattern -- `%` (any sequence) and `_` (any single character) -- so a literal search for a client " +
        "named \"50% Holdings\" doesn't have its `%` misinterpreted as a wildcard. SQL injection itself is prevented by a " +
        "completely separate mechanism in this same query: `\"documents.name ILIKE :term\", term: term` uses a bound parameter, " +
        "not string interpolation, so the term's contents (escaped or not) can never break out of the string literal it's bound " +
        "into. Both matter, for different reasons -- dropping the parameter binding would be an injection vulnerability; " +
        "dropping sanitize_sql_like alone would only be a search-correctness bug (unexpected wildcard matches), not a security one.",
      topics: ["sql-injection"],
    },
    {
      id: "search-q4",
      kind: "mcq",
      prompt: "When would PostgreSQL full-text search (tsvector/tsquery) be preferable to ILIKE '%term%' here?",
      options: [
        "Never -- ILIKE is always sufficient regardless of data volume",
        "At meaningful scale/relevance needs: ILIKE '%term%' can't use a standard B-tree index (leading wildcard defeats it) and does a sequential-ish scan, has no relevance ranking, and no language-aware stemming (\"filing\" won't match \"filed\") -- full-text search addresses all three with a GIN index",
        "Only when searching numeric fields",
        "ILIKE and full-text search perform identically; the choice is purely stylistic",
      ],
      correctIndex: 1,
      topics: ["database-indexes"],
      explanation:
        "`ILIKE '%term%'` (leading wildcard) can't be served by a plain B-tree index, so it scans more of the table as it " +
        "grows -- fine at this app's demo scale, a real cost at production document-management scale. It also has no concept " +
        "of relevance ranking (every match is equally \"good\") and no stemming (\"contract\" won't match \"contracts\" or " +
        "\"contracted\" beyond literal substring luck). PostgreSQL full-text search (tsvector columns + a GIN index, queried via " +
        "tsquery) solves all three, at the cost of more moving parts (generated/maintained tsvector columns, ts_rank for " +
        "ordering).",
    },
    {
      id: "search-q5",
      kind: "free_text",
      prompt: "Which fields touched by this search endpoint should be indexed, and which already are?",
      keyPoints: [
        "documents.matter_id, documents.created_by_id, documents.deleted_at already have indexes (see schema.rb) -- these serve the equality filters and the .kept scope directly.",
        "documents.name/description have no dedicated index -- the leading-wildcard ILIKE against them can't use a plain B-tree index anyway, so an index wouldn't help this particular query shape.",
        "matters.reference_number and clients.reference_number/name are joined-into but not filtered by equality here, so a plain index matters less than for the direct equality filters.",
      ],
      modelAnswer:
        "The equality filters this action applies (matter_id, client_id via the join, document_type, created_by_id) benefit " +
        "from indexes on those exact columns -- and documents.matter_id, documents.created_by_id, and documents.deleted_at " +
        "already have them (see db/schema.rb). The free-text ILIKE filter against documents.name/description, matters.name/reference_number, " +
        "and clients.name/reference_number is a different story: because it's `%term%` (wildcard on both sides), a standard " +
        "B-tree index can't be used to accelerate it regardless of whether one exists -- that's the specific gap full-text " +
        "search (a GIN index on a tsvector) would actually close, not a missing plain index.",
      topics: ["database-indexes"],
    },
  ],
  sqlExamples: [
    {
      title: "The composed search query (simplified)",
      sql:
        'SELECT "documents".* FROM "documents"\nINNER JOIN "matters" ON "matters"."id" = "documents"."matter_id"\nINNER JOIN "clients" ON "clients"."id" = "matters"."client_id"\nWHERE "documents"."matter_id" IN (/* accessible matter ids */)\n  AND "documents"."deleted_at" IS NULL\n  AND (documents.name ILIKE \'%contract%\' OR documents.description ILIKE \'%contract%\'\n       OR matters.name ILIKE \'%contract%\' OR ...)\nORDER BY "documents"."created_at" DESC\nLIMIT 20 OFFSET 0;',
      why: "The INNER JOINs exist purely to let the WHERE/ILIKE clause reach into matters.* and clients.* columns -- this app never needs a loaded Matter/Client Ruby object from this particular query.",
      index: "documents.matter_id and documents.deleted_at are indexed; the ILIKE '%term%' itself can't use a plain B-tree index regardless (see the full-text-search question above).",
      partOfTransaction: false,
      nPlusOneRisk: false,
    },
    {
      title: "What includes(:current_version, :created_by) actually prevents -- and what it doesn't",
      sql:
        '-- Without includes(:current_version), once per document in the page:\nSELECT "document_versions".* FROM "document_versions" WHERE "id" = ?;',
      why: "DocumentSerializer reads record.current_version&.version_number per document -- a real N+1 risk includes(:current_version) fixes. Worth checking yourself: DocumentSerializer only ever reads created_by_id (a plain column on documents, no join needed), never the full record.created_by association -- so :created_by in that same includes() isn't preventing an N+1 today, the same \"includes something never actually read\" situation the Create Matter lesson's debug scenario describes for MatterSerializer/client.",
      index: "index_document_versions_on_document_id supports the (avoided) per-row lookup.",
      partOfTransaction: false,
      nPlusOneRisk: true,
    },
  ],
  explanations: [
    {
      title: "Why does DocumentsController#search build the query across five separate private methods instead of one long chain?",
      body:
        "apply_search_filters, filter_by_text, filter_by_content_type, filter_by_date_range, apply_sort each handle one " +
        "independent, optional piece of the query. Because Active Record relations are immutable-and-chainable (each method " +
        "returns a new relation rather than mutating one), this decomposition costs nothing at query-build time and makes each " +
        "piece independently readable and testable, versus one sprawling conditional chain in a single method.",
      alternative:
        "A single long method with one `.where(...) if params[:x].present?` per line would produce the exact same final SQL. " +
        "The decomposition here is a readability/maintainability choice, not a performance one -- Active Record's laziness means " +
        "there's no cost difference between building the relation across five method calls versus one.",
      whatCouldGoWrong:
        "If any of these methods accidentally called `.to_a`, `.first`, `.count`, or otherwise forced evaluation partway " +
        "through (instead of returning an unexecuted relation), the laziness benefit would break -- you'd get one query per " +
        "intermediate step instead of one final query, and later filters wouldn't apply to an already-materialized result set.",
    },
  ],
  failureScenarios: [
    {
      title: "Invalid/unparseable date filter",
      trigger: "parse_date rescues ArgumentError and simply ignores that filter",
      httpStatus: 200,
      code: null,
      explanation: "A deliberate soft-fail: a malformed created_from/created_to is treated as \"no filter\", not a hard error.",
    },
    {
      title: "sort column not in the allowlist",
      trigger: "apply_sort falls back to order(created_at: :desc) if the requested column isn't in SORTABLE_COLUMNS",
      httpStatus: 200,
      code: null,
      explanation: "SORTABLE_COLUMNS is an explicit allowlist -- this prevents an arbitrary column name (or SQL fragment) reaching .order().",
    },
  ],
  challenge: {
    title: "Find and fix an N+1 query in the document search endpoint",
    instructions:
      "The real search action already includes(:current_version, :created_by). As an exercise: comment out just " +
      "`:current_version` from that includes call, seed 50+ documents, hit GET /documents/search, and count the SQL " +
      "SELECT ... FROM document_versions queries in the log -- confirm you see one per document instead of one total. Restore " +
      "the includes and confirm the count drops back down. Write a request spec that asserts a bounded query count using " +
      "ActiveRecord::QueryRecorder-style counting (or db-query-matchers, if you add it) so this can't silently regress.",
    relevantFiles: {
      backend: ["app/controllers/api/v1/documents_controller.rb", "app/serializers/document_serializer.rb", "spec/requests/api/v1/documents_spec.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/search.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/documents_controller.rb",
      "app/policies/document_policy.rb",
      "app/serializers/document_serializer.rb",
      "spec/requests/api/v1/documents_spec.rb",
    ],
  },
};
