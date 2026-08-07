export const lesson = {
  id: "download_document",
  title: "Downloading a document",
  description: "Why this app streams file bytes through its own controller instead of redirecting to a signed storage URL -- and what that buys you.",
  actionType: "download_document",
  difficulty: "intermediate",
  topics: ["authorization", "signed-urls", "idor", "audit-logging", "active-storage"],
  request: {
    method: "GET",
    endpoint: "/api/v1/document_versions/:id/download",
    parameters: [],
    headers: ["Authorization", "X-Organization-Id"],
  },
  flow: [
    { type: "route", label: "GET /api/v1/document_versions/:id/download", file: "config/routes.rb" },
    { type: "controller", label: "Api::V1::DocumentVersionsController#download", file: "app/controllers/api/v1/document_versions_controller.rb" },
    { type: "policy", label: "DocumentVersionPolicy#show? -- authorized before a single byte is streamed", file: "app/policies/document_version_policy.rb" },
    { type: "side_effect", label: "AuditEvent(\"document.downloaded\") recorded before the file is sent", file: "app/services/audit_events/record.rb" },
    { type: "storage", label: "@version.file.download reads the blob through this controller -- no signed URL is ever issued" },
    { type: "response", label: "Raw bytes, Content-Disposition: attachment; filename=..." },
    { type: "client", label: "Api.downloadVersion fetches with auth headers, reads the blob, triggers a save via a temporary object URL", file: "frontend/js/api.js" },
  ],
  predictionQuestion: {
    id: "download-predict",
    prompt: "Why can't the frontend just render a plain <a href=\"...\"> pointing at the file, the way a normal download link works?",
    keyPoints: [
      "The download endpoint requires Authorization and X-Organization-Id headers -- a plain <a href> navigation can't attach custom headers.",
      "Api.downloadVersion does its own fetch() with those headers, reads the response as a blob, and creates a temporary local object URL to trigger the browser's save behavior.",
      "This also means every download goes through the same authorization + audit-logging code path as any other authenticated request -- there's no unauthenticated URL that happens to work.",
    ],
    modelAnswer:
      "A plain `<a href=\"http://.../download\">` would issue a bare browser navigation with no Authorization or " +
      "X-Organization-Id header attached -- the server would reject it as unauthenticated before ever reaching the policy " +
      "check. Api.downloadVersion instead does its own `fetch()` with those headers, reads the response body as a Blob, " +
      "creates a short-lived `URL.createObjectURL(blob)`, and clicks a temporary anchor pointing at that local blob URL to " +
      "trigger the browser's normal save behavior -- then immediately revokes the object URL. The practical effect: there is " +
      "no code path where a file downloads without going through authentication, authorization, and the audit-log write.",
  },
  interviewQuestions: [
    {
      id: "download-q1",
      kind: "free_text",
      prompt: "Why should the frontend never receive a permanent, unauthenticated storage URL for a document?",
      keyPoints: [
        "A permanent URL, once issued, bypasses this app's own authorization entirely for as long as it's valid/known -- anyone with the URL can fetch the file, no token required.",
        "It can leak: browser history, referrer headers, logs, screenshots, forwarded links, cached proxies.",
        "It decouples \"can view this file\" from \"currently has a valid session and permission\" -- exactly the coupling this app's authorization model depends on.",
      ],
      modelAnswer:
        "A permanent URL is a standing credential that's completely disconnected from this app's authentication and " +
        "authorization -- once issued, anyone who obtains it (via browser history, a referrer header, a proxy cache, a " +
        "forwarded chat message, a leaked log line) can fetch the file forever, with no token, no organization check, no " +
        "policy check, and no audit trail. This app's whole authorization model is built around re-checking permission on " +
        "every request; a permanent URL is a way to permanently bypass that model for one specific file.",
      topics: ["signed-urls", "idor"],
    },
    {
      id: "download-q2",
      kind: "mcq",
      prompt: "At what point in the download flow must authorization happen?",
      options: [
        "After the file bytes have started streaming, as a safety net",
        "Before a single byte of the file is read from storage or sent to the client",
        "It's optional for downloads, since the file already exists",
        "Only for the first download of a given version; subsequent downloads skip the check",
      ],
      correctIndex: 1,
      topics: ["authorization"],
      explanation:
        "DocumentVersionsController#download calls `authorize @version, :show?` as its very first line, before " +
        "AuditEvents::Record.call and before `@version.file.download`. Authorizing after streaming has begun would mean bytes " +
        "already left the server by the time a 403 could be decided -- too late to matter.",
    },
    {
      id: "download-q3",
      kind: "mcq",
      prompt: "Should unauthorized access to a document version return 403 Forbidden or 404 Not Found?",
      options: [
        "Always 403, so the client knows to prompt for different credentials",
        "404 for a cross-tenant/inaccessible id (consistent with this app's whole not-found policy); 403 only applies once a record is already known-and-loaded but a specific action on it is disallowed for an otherwise-visible record",
        "It doesn't matter as long as no file data is returned",
        "401, since it's fundamentally an authentication problem",
      ],
      correctIndex: 1,
      topics: ["idor"],
      explanation:
        "Here, `set_version` loads through `DocumentVersion.where(document: policy_scope(Document)).find(params[:id])` -- an " +
        "id outside the accessible scope raises RecordNotFound (404) before `authorize` is even reached, consistent with this " +
        "app's rule that cross-tenant existence is never confirmed. A genuine 403 case would be a *visible* record where a " +
        "narrower rule still says no -- this app's download uses :show?, the same visibility check as viewing the version at " +
        "all, so in practice \"can see it\" and \"can download it\" are the same boundary here.",
    },
    {
      id: "download-q4",
      kind: "free_text",
      prompt: "How should a download be audited, and why before the bytes are sent rather than after?",
      keyPoints: [
        "AuditEvents::Record.call writes a \"document.downloaded\" event with actor, the version as auditable, and request metadata (IP/user agent).",
        "It's written before send_data, so the audit record reflects an authorized attempt to download, independent of whether the network transfer itself later succeeds or is interrupted.",
        "This makes the audit trail a record of \"who was granted access\", not \"whose download definitely completed\" -- a meaningful and deliberate distinction for a legal-document system.",
      ],
      modelAnswer:
        "The controller calls AuditEvents::Record.call (action: \"document.downloaded\", actor, auditable: @version) " +
        "immediately after the authorization check and before `send_data` streams the file. Writing it before the transfer " +
        "means the audit trail records \"this authorized user was granted access to this file\", independent of whether the " +
        "actual byte transfer later completes, gets interrupted, or the client cancels partway through -- which is the " +
        "meaningful legal/compliance question for a document management system, not \"did the TCP connection finish cleanly.\"",
      topics: ["audit-logging"],
    },
  ],
  explanations: [
    {
      title: "Why stream through the Rails controller instead of redirecting to a short-lived signed Active Storage URL?",
      body:
        "Active Storage can generate a signed, time-limited URL (`rails_blob_url`) that bypasses the Rails app entirely for " +
        "the actual transfer -- faster and cheaper at scale, since the app server isn't tied up proxying bytes. This app " +
        "deliberately doesn't use that for downloads: streaming through the controller (`send_data @version.file.download`) " +
        "means every byte of the transfer stays behind the exact same authorization check as any other request, for the exact " +
        "duration of that request -- there's no separate URL whose own, independent expiry window becomes the only remaining " +
        "guard.",
      alternative:
        "A signed URL with a short (e.g. 5-minute) expiry is a completely reasonable choice for many apps, and is what most " +
        "production systems at scale actually do, to avoid the app server becoming a bandwidth bottleneck for file transfers. " +
        "The trade-off is real: for that 5-minute window, anyone with the URL (not just the originally authorized user/session) " +
        "can use it -- a smaller, time-boxed version of the same concern permanent URLs have, and one this app's design " +
        "explicitly avoids by keeping every byte behind a live, per-request authorization check.",
      whatCouldGoWrong:
        "The chosen approach's own cost: every download ties up an app server process/thread for the duration of the " +
        "transfer, which doesn't scale as well as offloading to the storage service directly. For a legal-document app at this " +
        "scale, that trade-off favors the stronger authorization guarantee; a high-throughput consumer file-sharing product " +
        "might reasonably choose the opposite.",
    },
  ],
  failureScenarios: [
    {
      title: "Version belongs to an inaccessible document (cross-tenant or non-member)",
      trigger: "policy_scope(Document) excludes it before .find ever runs",
      httpStatus: 404,
      code: "not_found",
      explanation: "Identical shape to a nonexistent id -- see the organization-selection lesson.",
    },
    {
      title: "Viewer role attempts to download",
      trigger: "Actually allowed -- DocumentVersionPolicy#show? only requires matter_accessible?, which viewers satisfy",
      httpStatus: 200,
      code: null,
      explanation: "Downloading/viewing requires only matter visibility, not editor+ -- a deliberate, narrower bar than uploading a new version.",
    },
  ],
  challenge: {
    title: "Add a request spec proving download requires re-authorization on every call, not a cached decision",
    instructions:
      "Write a request spec: as an editor, check out and download a document version successfully. Then remove that user's " +
      "MatterMembership entirely (simulating being removed from the matter) and attempt the same download again with the same " +
      "(still otherwise valid) token -- assert it now returns 404, proving authorization is re-evaluated fresh on every " +
      "request rather than cached from an earlier successful check.",
    relevantFiles: {
      backend: ["spec/requests/api/v1/document_versions_spec.rb", "app/policies/document_version_policy.rb"],
    },
  },
  relevantFiles: {
    frontend: ["frontend/js/views/document_versions.js", "frontend/js/api.js"],
    backend: [
      "config/routes.rb",
      "app/controllers/api/v1/document_versions_controller.rb",
      "app/policies/document_version_policy.rb",
      "app/services/audit_events/record.rb",
      "spec/requests/api/v1/document_versions_spec.rb",
    ],
  },
};
