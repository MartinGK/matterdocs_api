export const lesson = {
  id: "upload_document",
  title: "Uploading a document",
  description: "A multipart request, Active Storage underneath, and why the server never trusts the browser's word on what kind of file this is.",
  actionType: "upload_document",
  difficulty: "intermediate",
  topics: ["active-storage", "multipart", "mime-sniffing", "background-jobs", "file-validation"],
  request: {
    method: "POST",
    endpoint: "/api/v1/matters/:matter_id/documents",
    parameters: ["name", "description", "document_type", "file", "version_notes"],
    headers: ["Authorization", "X-Organization-Id", "Content-Type: multipart/form-data (set by the browser, not the app)"],
  },
  flow: [
    { type: "route", label: "POST /api/v1/matters/:matter_id/documents", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::DocumentsController#create", file: "app/controllers/api/v1/documents_controller.rb" },
    { type: "policy", label: "DocumentPolicy#create? -- matter role editor+, matter must be open", file: "app/policies/document_policy.rb" },
    { type: "service", label: "Documents::InspectUpload.call -- sniffs the real content type from bytes (Marcel), computes SHA-256, checks size", file: "app/services/documents/inspect_upload.rb" },
    { type: "transaction", label: "ActiveRecord::Base.transaction" },
    { type: "model", label: "Document + its first DocumentVersion (version_number 1) created together", file: "app/services/documents/create.rb" },
    { type: "storage", label: "ActiveStorage::Blob + Attachment rows written; bytes go to the configured storage service" },
    { type: "side_effect", label: "AuditEvent(\"document.created\") recorded", file: "app/services/audit_events/record.rb" },
    { type: "job", label: "DocumentVersions::ProcessFileJob.perform_later, enqueued after commit", file: "app/jobs/document_versions/process_file_job.rb" },
    { type: "serializer", label: "DocumentSerializer", file: "app/serializers/document_serializer.rb" },
    { type: "response", label: "HTTP 201 Created, {data: document}" },
  ],
  predictionQuestion: {
    id: "upload-predict",
    prompt: "The browser sends a Content-Type for the uploaded file (e.g. from the file picker). Does the server trust it?",
    keyPoints: [
      "No -- Documents::InspectUpload sniffs the real content type from the file's bytes using Marcel, ignoring the client-supplied header.",
      "The sniffed type is checked against DocumentVersion::ALLOWED_CONTENT_TYPES.",
      "This happens before anything is persisted.",
    ],
    modelAnswer:
      "It doesn't trust the client-supplied Content-Type at all. Documents::InspectUpload calls " +
      "Marcel::MimeType.for(@uploaded_file, name: ...), which inspects the actual byte content (magic numbers/structure), not " +
      "the multipart header the browser attached. That sniffed type is what gets checked against " +
      "DocumentVersion::ALLOWED_CONTENT_TYPES -- a file renamed from evil.exe to report.pdf with a spoofed multipart header " +
      "would still be identified and rejected as whatever it actually is, before a single byte is persisted.",
  },
  interviewQuestions: [
    {
      id: "upload-q1",
      kind: "mcq",
      prompt: "Where is the physical uploaded file actually stored?",
      options: [
        "As a BLOB column directly in the documents table",
        "Base64-encoded inside the JSON response",
        "In whatever service Active Storage is configured with (local disk in this app's development/docker setup) -- the database only stores metadata about it",
        "In Redis, for fast retrieval",
      ],
      correctIndex: 2,
      topics: ["active-storage"],
      explanation:
        "Active Storage separates file bytes from the database entirely: an ActiveStorage::Blob row holds metadata (key, " +
        "filename, content_type, byte_size, checksum) and the actual bytes live in whatever storage service is configured " +
        "(config/storage.yml -- local disk here, S3/GCS in a typical production setup) under that opaque `key`. The database " +
        "never holds the file content itself.",
    },
    {
      id: "upload-q2",
      kind: "free_text",
      prompt: "What exactly does Active Storage store in PostgreSQL for one uploaded file?",
      keyPoints: [
        "An active_storage_blobs row: key, filename, content_type, byte_size, checksum, metadata.",
        "An active_storage_attachments row: joins a blob to the owning record (DocumentVersion here) via record_type/record_id/name, so has_one_attached :file works.",
        "No file bytes in either table -- only metadata and a key pointing at the storage service.",
      ],
      modelAnswer:
        "Two rows, no file content: an active_storage_blobs row (key, filename, content_type, byte_size, a base64 checksum of " +
        "the bytes, and a metadata JSON column) describing the file, and an active_storage_attachments row that's the actual " +
        "join between that blob and the DocumentVersion it belongs to (record_type: \"DocumentVersion\", record_id, name: " +
        "\"file\") -- this is what makes `has_one_attached :file` on DocumentVersion resolve to the right blob. The bytes " +
        "themselves live entirely outside PostgreSQL, in the configured storage service.",
      topics: ["active-storage"],
    },
    {
      id: "upload-q3",
      kind: "mcq",
      prompt: "Why should the server never trust the MIME type the client's multipart request declares for the file?",
      options: [
        "It's always wrong due to browser bugs",
        "A client (or attacker) fully controls that header and can set it to anything, regardless of the file's actual content -- trusting it would let a disguised executable or script pass a content-type allowlist check",
        "Multipart requests don't actually carry a per-file Content-Type",
        "It's only a performance concern, not a security one",
      ],
      correctIndex: 1,
      topics: ["mime-sniffing"],
      explanation:
        "The multipart Content-Type for a file part is exactly as trustworthy as any other client-supplied header -- which is " +
        "to say, not at all, for security decisions. Marcel-based content sniffing (reading the file's actual magic " +
        "bytes/structure) is the standard mitigation, used here in Documents::InspectUpload#detect_content_type.",
    },
    {
      id: "upload-q4",
      kind: "free_text",
      prompt: "When should file processing (like DocumentVersions::ProcessFileJob) happen asynchronously instead of inline in the request?",
      keyPoints: [
        "When it does work that isn't needed to answer the HTTP request itself (the response only needs the version's own metadata, already computed synchronously).",
        "When the work could be slow/variable (virus scanning, thumbnailing, OCR) and would otherwise hold the HTTP connection open.",
        "The job is enqueued with perform_later, after the transaction commits -- important, so it never processes a version that got rolled back.",
      ],
      modelAnswer:
        "Whenever the work isn't required to produce the HTTP response, and especially when it's slow or has variable latency " +
        "(this app's job re-verifies checksum/size/content-type from the stored file; a production version might add virus " +
        "scanning, thumbnailing, or OCR, which are exactly the kind of unpredictable-latency work you don't want blocking a " +
        "request/response cycle). The key detail in this codebase is *when* it's enqueued -- `perform_later` is called after " +
        "the transaction block closes, not inside it, so a job is only ever enqueued for a version that actually committed; " +
        "enqueuing inside the transaction risks a job processing a DocumentVersion id that a later rollback made never exist.",
      topics: ["background-jobs"],
    },
  ],
  explanations: [
    {
      title: "Why is file inspection (Documents::InspectUpload) a separate step from Documents::Create, called before the transaction opens?",
      body:
        "InspectUpload can reject the upload (unsupported type, too large) without ever touching the database -- calling it " +
        "before the transaction means a doomed-to-fail upload never opens a transaction at all. It also means the checksum and " +
        "detected content type are known values *before* the DocumentVersion row is built, rather than being filled in by a " +
        "second write later.",
      alternative:
        "Content-type/size validation could instead be plain ActiveRecord validations on DocumentVersion. The problem is that " +
        "validations run against attributes already assigned to the model -- by the time a validation could inspect the file, " +
        "you'd already need the sniffed content_type as an attribute, which means the sniffing has to happen before validation " +
        "anyway. Doing it as an explicit upfront service step (rather than inside a validation callback) keeps that sequencing " +
        "obvious instead of implicit in callback order.",
      whatCouldGoWrong:
        "If size/type checks ran *after* persisting the blob (e.g. inside an after_create callback), a rejected upload would " +
        "still have written bytes to the storage service before being rolled back at the database layer -- an orphaned blob on " +
        "disk/S3 with no referencing row. Checking before the transaction avoids that class of cleanup problem entirely.",
    },
  ],
  failureScenarios: [
    {
      title: "Unsupported file type (after byte-sniffing, not the client's claimed type)",
      trigger: "Documents::InspectUpload raises UnsupportedFileTypeError",
      httpStatus: 415,
      code: "unsupported_file_type",
      explanation: "415 Unsupported Media Type -- specifically about the payload's format, distinct from a validation error.",
    },
    {
      title: "File exceeds MAX_UPLOAD_SIZE_MB",
      trigger: "Documents::InspectUpload raises FileTooLargeError",
      httpStatus: 413,
      code: "file_too_large",
      explanation: "413 Payload Too Large.",
    },
    {
      title: "Matter is closed or archived",
      trigger: "Matter#accepting_documents? is false",
      httpStatus: 422,
      code: "matter_not_open",
      explanation: "Checked before InspectUpload even runs in Documents::Create -- no reason to process a file for a matter that can't accept it.",
    },
    {
      title: "Viewer or non-member attempts to upload",
      trigger: "DocumentPolicy#create? -- matter_role_at_least?(matter, :editor) is false",
      httpStatus: 403,
      code: "forbidden",
      explanation: "Editor role or above is required; viewers cannot create documents.",
    },
  ],
  challenge: {
    title: "Reject files whose detected MIME type doesn't match the allowed list -- prove it",
    instructions:
      "Documents::InspectUpload already does this. Write (or extend) a request spec that uploads a file with a spoofed " +
      "multipart Content-Type (e.g. a .txt file's bytes, but declared as application/pdf) and asserts the response is 415 " +
      "unsupported_file_type -- proving the rejection is driven by sniffed content, not the declared header.",
    relevantFiles: {
      backend: ["app/services/documents/inspect_upload.rb", "spec/requests/api/v1/documents_spec.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/matter_documents.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/documents_controller.rb",
      "app/policies/document_policy.rb",
      "app/services/documents/create.rb",
      "app/services/documents/inspect_upload.rb",
      "app/models/document_version.rb",
      "app/jobs/document_versions/process_file_job.rb",
      "spec/requests/api/v1/documents_spec.rb",
    ],
  },
};
