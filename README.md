# MatterDocs API

A multi-tenant document management API for law firms, inspired by the core
concepts of NetDocuments. Built as an educational, interview-preparation
project demonstrating production-style Rails API design: domain modeling,
multi-tenancy, authorization, secure file handling, background jobs,
concurrency control, and testing.

The API itself has no frontend requirement -- it's meant to be consumed
programmatically. A minimal vanilla-JS test UI is included anyway (see
[Frontend](#frontend)) purely so the API can be clicked through instead
of only exercised via curl/Swagger; it's not part of the API's design.

## Table of contents

1. [Product overview](#product-overview)
2. [Architecture](#architecture)
3. [Domain model](#domain-model)
4. [Why Matter is the central business entity](#why-matter-is-the-central-business-entity)
5. [Technology stack](#technology-stack)
6. [Setup](#setup)
7. [Environment variables](#environment-variables)
8. [Authentication](#authentication)
9. [Multi-tenancy](#multi-tenancy)
10. [Authorization model](#authorization-model)
11. [Document versioning](#document-versioning)
12. [Checkout behavior](#checkout-behavior)
13. [Concurrency decisions](#concurrency-decisions)
14. [Background jobs](#background-jobs)
15. [Testing strategy](#testing-strategy)
16. [API documentation](#api-documentation)
17. [Security considerations](#security-considerations)
18. [Trade-offs](#trade-offs)
19. [Potential production improvements](#potential-production-improvements)
20. [Frontend](#frontend)
21. [curl examples](#curl-examples)

## Product overview

MatterDocs is a document management API for law firms. A firm
(**Organization**) creates **Clients**, each of which can have multiple
**Matters** (a lawsuit, contract negotiation, acquisition, investigation,
regulatory consultation — any legal engagement). Users collaborate inside
matters and upload **Documents**, each of which can have multiple immutable
**Document Versions**.

```
Organization → Clients → Matters → Documents → Document Versions
```

Access to documents is determined primarily by membership and role at the
**Matter** level, not just organization membership — see
["Why Matter is the central business entity"](#why-matter-is-the-central-business-entity).

## Architecture

Standard Rails API-only app (`config.api_only = true`), no view layer. A
few structural choices worth calling out:

- **Thin controllers, service objects for workflows.** Controllers do
  routing, param extraction, and authorization; anything that touches more
  than one model or has a business rule (creating a matter and making its
  creator the owner, creating a document version under a lock) lives in a
  service object under `app/services`.
- **Plain-Ruby serializers** (`app/serializers`) instead of a
  serialization gem. Each is a ~10-line class implementing `#attributes`;
  simple enough not to need `active_model_serializers` or `jsonapi-rb`.
- **Pundit for authorization**, with all policies sharing a small set of
  helpers (`matter_role_at_least?`, `matter_accessible?`,
  `organization_admin?`) defined once on `ApplicationPolicy`.
- **`Current` (`ActiveSupport::CurrentAttributes`)** holds the
  request-scoped `user`, `organization`, and `membership` — set once by
  two controller concerns (`Authenticatable`, `OrganizationScoped`) and
  read by policies and controllers for the rest of the request.
- **Custom domain errors** (`app/lib/matter_docs/errors.rb`), each
  carrying its own HTTP status, rescued centrally in
  `ApplicationController` — no scattered `rescue`/`render` calls in
  individual controllers.

## Domain model

```mermaid
erDiagram
    ORGANIZATION ||--o{ MEMBERSHIP : has
    USER ||--o{ MEMBERSHIP : has
    ORGANIZATION ||--o{ CLIENT : has
    ORGANIZATION ||--o{ MATTER : "has (denormalized)"
    CLIENT ||--o{ MATTER : has
    MATTER ||--o{ MATTER_MEMBERSHIP : has
    USER ||--o{ MATTER_MEMBERSHIP : has
    MATTER ||--o{ DOCUMENT : has
    USER ||--o{ DOCUMENT : creates
    DOCUMENT ||--o{ DOCUMENT_VERSION : has
    DOCUMENT }o--o| DOCUMENT_VERSION : "current_version"
    USER ||--o{ DOCUMENT_VERSION : creates
    ORGANIZATION ||--o{ AUDIT_EVENT : has
    USER ||--o{ AUDIT_EVENT : "acts as"

    ORGANIZATION {
        string name
        string slug UK
    }
    USER {
        string email UK
        string password_digest
        string first_name
        string last_name
        boolean active
    }
    MEMBERSHIP {
        bigint user_id FK
        bigint organization_id FK
        integer role "admin/lawyer/assistant"
    }
    CLIENT {
        bigint organization_id FK
        string name
        string reference_number "unique per org"
        boolean active
    }
    MATTER {
        bigint client_id FK
        bigint organization_id FK "denormalized"
        string name
        string reference_number "unique per org"
        text description
        integer status "open/closed/archived"
        datetime opened_at
        datetime closed_at
    }
    MATTER_MEMBERSHIP {
        bigint matter_id FK
        bigint user_id FK
        integer role "viewer/editor/owner"
    }
    DOCUMENT {
        bigint matter_id FK
        bigint created_by_id FK
        string name
        text description
        string document_type
        bigint current_version_id FK
        bigint checked_out_by_id FK
        datetime checked_out_at
        datetime deleted_at
    }
    DOCUMENT_VERSION {
        bigint document_id FK
        bigint created_by_id FK
        integer version_number "unique per document"
        text notes
        string checksum
        bigint file_size
        string content_type
    }
    AUDIT_EVENT {
        bigint organization_id FK
        bigint actor_id FK
        string action
        string auditable_type
        bigint auditable_id
        jsonb metadata
        inet ip_address
        string user_agent
        datetime created_at
    }
```

A few modeling decisions worth explaining:

- **`matters.organization_id` is denormalized** from `client.organization_id`.
  Matter is queried and authorized by organization on nearly every
  request; storing the tenant id directly avoids a join through `clients`
  everywhere and lets Postgres enforce "reference number unique within the
  organization" with a plain composite index instead of a cross-table
  constraint. Kept in sync by a `before_validation` callback and never
  changed after creation.
- **Integer-backed Rails enums**, not a Postgres native enum type, for
  `role` and `status` columns. Reasoning: a Postgres enum requires a
  migration to add/rename a value and is awkward to introspect from plain
  SQL; a Rails integer enum is renamable in Ruby alone, indexes and
  compares as cheaply as any integer, and the mapping is version-controlled
  in the model. The trade-off is that raw SQL against the table shows `0`
  instead of `"admin"` — acceptable for an app whose data access always
  goes through Active Record.
- **Soft deletion via explicit scopes** (`Document.kept` / `.discarded`),
  never a `default_scope`. A `default_scope` for soft-deletion is a classic
  Rails footgun: it silently hides rows from console/admin use, interacts
  badly with joins and `.unscoped`, and is easy to forget is even active.
  Every query that needs to exclude deleted documents says so explicitly.
- **`AuditEvent` is append-only**: no `updated_at` column, and the model
  raises `ActiveRecord::ReadOnlyRecord` on any `update`/`destroy` attempt,
  even from trusted internal code.

## Why Matter is the central business entity

A law firm's real unit of work is the *engagement* — the lawsuit, the
acquisition, the regulatory filing — not the client relationship as a
whole and not the individual document. A client can have many
simultaneous, unrelated matters staffed by different teams; who should see
a given document depends on who's staffed on *that specific matter*, not
on who works for the firm or who represents the client generally.

That's why authorization in this app is matter-centric rather than purely
organization-centric:

- Organization role (`admin`/`lawyer`/`assistant`) governs firm-wide
  administrative capabilities — creating clients, seeing the org-wide audit
  log — but says nothing about which matters a lawyer can see.
- Matter role (`viewer`/`editor`/`owner`), granted per-user per-matter via
  `MatterMembership`, is what actually gates documents, versions, and
  checkout. A lawyer with zero matter memberships (other than org admins)
  sees zero matters and zero documents.
- Documents and document versions never carry their own ACL — they
  inherit access from their matter. This keeps the authorization model to
  one real decision point (`MatterPolicy`) instead of duplicating role
  logic across every resource under a matter.

## Technology stack

Every gem below is version-pinned exactly in the `Gemfile` (not `~>` /
`>=`), for reproducible builds. Full list in the `Gemfile`; the ones worth
naming:

| Layer | Gem | Version |
|---|---|---|
| Language / framework | Ruby | 3.4.7 |
| | Rails (API-only) | 8.1.3.1 |
| Database | pg | 1.5.9 |
| App server | puma | 6.6.0 |
| Auth | bcrypt | 3.1.20 |
| | jwt | 3.2.0 |
| Authorization | pundit | 2.5.2 |
| Pagination | pagy | 9.4.0 (see [Trade-offs](#trade-offs) for why not the latest 43.x) |
| Rate limiting | rack-attack | 6.8.0 |
| CORS | rack-cors | 3.0.0 |
| API docs | rswag-api / rswag-ui / rswag-specs | 2.17.0 |
| Testing | rspec-rails | 8.0.4 |
| | factory_bot_rails | 6.5.1 |
| | faker | 3.8.0 |
| | shoulda-matchers | 6.4.0 |
| | pundit-matchers | 4.0.0 |
| | database_cleaner-active_record | 2.2.0 |
| Linting | rubocop-rails-omakase | 1.1.0 |
| | rubocop-rspec | 3.10.2 |
| Security scanning | brakeman | 7.1.1 |
| | bundler-audit | 0.9.2 |
| Database | PostgreSQL | 16 (Docker image `postgres:16-alpine`) |

## Setup

### Requirements

- Docker and Docker Compose (recommended — see below), **or**
- Ruby 3.4.7, Bundler, and PostgreSQL 16 running locally.

### With Docker (recommended)

```bash
cp .env.example .env   # optional for Docker; docker-compose.yml sets its own env
docker compose up --build
```

This builds the app image, starts Postgres (with a health check the app
waits on), and boots Puma on `http://localhost:3000`.

In another terminal, set up the database:

```bash
docker compose exec app bin/rails db:prepare   # create + migrate
docker compose exec app bin/rails db:seed      # optional: sample data (see below)
```

Other useful commands, all run inside the `app` container:

```bash
docker compose exec app bin/rails db:migrate
docker compose exec -e RAILS_ENV=test -e DATABASE_NAME=matterdocs_api_test app bundle exec rspec
docker compose exec app bundle exec rubocop
docker compose exec app bundle exec brakeman -q
```

Both `-e` overrides are needed, not just `RAILS_ENV`: `docker-compose.yml`
sets both `RAILS_ENV=development` and `DATABASE_NAME=matterdocs_api_development`
directly on the container, and `config/database.yml` reads `DATABASE_NAME`
from `ENV` regardless of which Rails environment is active. Passing
`-e RAILS_ENV=test` alone still resolves the *development* database name,
so RSpec would silently run (and `database_cleaner` would truncate)
against development data instead of an isolated test database. Run
`bin/rails db:test:prepare` once with both overrides set before the first
test run in a fresh container.

### Without Docker

```bash
bundle install
cp .env.example .env   # adjust DATABASE_* if not using the defaults
bin/rails db:prepare
bin/rails db:seed      # optional
bin/rails server
```

Requires a local PostgreSQL 16 server reachable with the credentials in
`.env` (defaults: user/password `matterdocs`/`matterdocs`, database
`matterdocs_api_development`).

### Seed data / development login credentials

`bin/rails db:seed` creates one organization ("Harborview Legal Partners")
with a realistic set of clients, matters, memberships, documents, versions,
and audit events. **Development only** — never used in production.

| Email | Password | Organization role |
|---|---|---|
| `admin@harborview.example` | `password123` | admin |
| `lawyer1@harborview.example` | `password123` | lawyer |
| `lawyer2@harborview.example` | `password123` | lawyer |
| `assistant@harborview.example` | `password123` | assistant |

## Environment variables

See `.env.example` for the full list with defaults. The important ones:

| Variable | Purpose |
|---|---|
| `DATABASE_HOST` / `PORT` / `USERNAME` / `PASSWORD` / `NAME` | PostgreSQL connection |
| `JWT_SECRET` | Symmetric secret signing access tokens. Falls back to `Rails.application.secret_key_base` if unset — set an explicit long random value in production. |
| `MAX_UPLOAD_SIZE_MB` | Maximum accepted document version size (default 20). |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins (default `*`). |

## Authentication

JWT, stateless, `Authorization: Bearer <token>` header.

- `POST /api/v1/auth/register` — creates a user, returns a token.
- `POST /api/v1/auth/login` — verifies email/password (`Authentication::AuthenticateUser`), returns a token, records a `user.logged_in` audit event **per organization the user belongs to** (a login isn't tied to one org, and `AuditEvent.organization_id` is required — see the model for the full reasoning).
- `GET /api/v1/me` — current user profile + organization memberships.

Access tokens (`Authentication::JsonWebToken`) are short-lived — **15
minutes** — and carry only `user_id`, `iat`, `exp`. Login is rate-limited
by IP and by submitted email via Rack::Attack (5 attempts / 20s per IP, 5 /
minute per email) to blunt credential-stuffing.

**Token revocation / refresh tokens (not implemented, by design — kept
simple for this project):** in production, this two-token pattern is
standard:

- Issue a short-lived access token (as now) plus a long-lived, opaque
  **refresh token**, stored server-side (e.g. a `refresh_tokens` table
  keyed by a hash of the token, with `user_id`, `expires_at`, and
  `revoked_at`).
- `POST /api/v1/auth/refresh` exchanges a valid, unrevoked refresh token
  for a new access token (and, for rotation, a new refresh token —
  invalidating the old one so a stolen-and-reused refresh token is
  detectable).
- Logout / "sign out everywhere" sets `revoked_at` on the refresh token(s).
  Access tokens themselves stay stateless (no revocation list to check on
  every request) — their 15-minute expiry is the bound on how long a
  compromised access token remains usable after revocation.

## Multi-tenancy

Every business endpoint (everything except `/auth/*` and `/me`) requires
an `X-Organization-Id` header. The `OrganizationScoped` controller concern:

1. Reads the header; missing → `400 organization_not_selected`.
2. Looks up the caller's `Membership` for that organization; not found →
   `403 organization_mismatch` (never `404` — the header is an explicit
   client assertion, not a resource lookup, so there's no
   existence-leak concern here the way there is for record IDs).
3. Sets `Current.organization` and `Current.membership` for the rest of
   the request.

**Deliberately not a `default_scope`.** Every controller instead goes
through Pundit's `policy_scope` (e.g. `policy_scope(Client)`,
`policy_scope(Matter)`) which filters by `Current.organization` explicitly
in each policy's `Scope` class. This is the safer pattern for two reasons:
a `default_scope` is invisible at the call site (easy to forget it's
there, easy to accidentally bypass with `.unscoped`), and it can't express
"admins see everything in the org, everyone else sees only their matters"
— which the app genuinely needs.

**IDOR prevention**: `show`/`update`/etc. actions always look records up
through `policy_scope(...).find(id)`, never `Model.find(id)`. Guessing a
valid ID from another organization (or a matter you're not staffed on)
raises `ActiveRecord::RecordNotFound`, mapped centrally to the *same*
generic `404 not_found` response used for genuinely nonexistent IDs — see
`spec/requests/api/v1/tenant_isolation_spec.rb`, which asserts the two
responses are byte-for-byte identical.

## Authorization model

Pundit policies, one per resource, sharing helpers on `ApplicationPolicy`:

```ruby
matter_accessible?(matter)          # org admin, or has any MatterMembership
matter_role_at_least?(matter, role) # org admin, or matter role >= role
organization_admin?                 # Current.membership&.admin?
```

| Resource | Rule |
|---|---|
| Client | Any org member can view; assistants cannot create/update. |
| Matter | Org admins see/manage everything. Everyone else needs a `MatterMembership`; only owners (or org admins) can update/close/archive/manage members/view its audit log. |
| Document / DocumentVersion | Inherit the matter's role: viewer → read + download; editor → + create/update; owner (or org admin) → + soft-delete/restore. |
| AuditEvent (org-wide) | Org admins only. |

Two policy-design choices worth calling out:

- **Non-members get 404, not 403.** `MatterPolicy::Scope` (and
  `DocumentPolicy::Scope`, built on top of it) excludes matters/documents
  the caller has no membership in *before* `find` ever runs, so a
  non-member's request looks identical to a request for a nonexistent ID.
- **State-dependent checks live in services, not policies.** Whether *this
  specific user* may create a document version depends on live checkout
  state (`document.checked_out_by_id`), which can change between an
  unlocked policy check and a locked write. `DocumentVersionPolicy#create?`
  only checks the *role* (editor+); `Documents::CreateVersion` checks
  checkout ownership *inside* the same row-locked transaction that writes
  the version, so there's no window for a race between the two.

## Document versioning

`Documents::Create` creates a `Document` and its first `DocumentVersion`
(`version_number: 1`) together, in a transaction — a document with zero
versions isn't a meaningful state here.

Every subsequent version goes through `Documents::CreateVersion` (see
[Concurrency decisions](#concurrency-decisions)). Versions are immutable
after creation — `DocumentVersion#before_update` raises
`ActiveRecord::ReadOnlyRecord` for any change to `document_id`,
`version_number`, `notes`, or `created_by_id`. The one deliberate
exception: `checksum`, `file_size`, and `content_type` may still be
updated, because `DocumentVersions::ProcessFileJob` legitimately
recomputes them after creation (see below).

**File type/size validation never trusts the client.** `Documents::InspectUpload`
sniffs the real content type from the file's magic bytes via `Marcel`
(the library Active Storage itself uses for analysis) — the
client-supplied multipart `Content-Type` header is ignored entirely for
this decision. Unsupported types → `415`; over
`MAX_UPLOAD_SIZE_MB` (default 20MB) → `413`. A SHA-256 checksum is
computed synchronously from the same bytes before anything is persisted.

## Checkout behavior

- `POST /api/v1/documents/:id/check_out` — editors and owners only,
  rejected with `409 document_checked_out` if someone already holds it.
- `DELETE /api/v1/documents/:id/check_out` — the checkout owner, or a
  matter owner (or org admin) can force-release someone else's checkout.
  Anyone else gets `403`.
- While checked out, `Documents::CreateVersion` only accepts a new version
  from the checkout owner (`409` for anyone else); if the document isn't
  checked out, any editor/owner may create one.

Checkout/check-in both use the same pessimistic-lock pattern as version
creation (below) — two simultaneous checkout attempts must not both
succeed.

## Concurrency decisions

`Documents::CreateVersion` is the concurrency-critical path in the app.
Two requests can legitimately race to add "the next version" of the same
document — two open tabs, a client retry, two collaborators uploading at
once. Without protection:

- Both could read `document_versions.maximum(:version_number)` as `N`
  before either commits, and both try to insert `N + 1` — the unique index
  on `(document_id, version_number)` catches *one* of them, but as an ugly
  `PG::UniqueViolation` instead of a well-defined outcome.
- Both could then race to set `document.current_version_id`, with the
  "loser" of that race silently overwriting the "winner"'s pointer — even
  if version numbering were otherwise safe.

The fix: `Documents::CreateVersion` opens a transaction and takes a
**pessimistic row lock** (`Document.lock.find(id)`, i.e. `SELECT ... FOR
UPDATE`) on the parent `Document` row before computing the next version
number or checking checkout state. The second transaction blocks at that
`lock.find` call until the first commits (or rolls back), so it always
computes the version number and reads checkout state from committed,
up-to-date data — never from a stale read.

**Why a lock instead of optimistic concurrency (a `lock_version` column
and retry-on-conflict)?** Version creation also does non-idempotent work —
attaching a file to storage, writing an audit event — that shouldn't be
redone on a retry. A pessimistic lock serializes the two requests instead
of letting one fail and requiring a safe-to-repeat retry; given the
work involved per version, waiting briefly for a lock is simpler and
cheaper than building a retry-safe version of that work.

This is verified with an actual concurrency test, not just reasoned about:
`spec/services/documents/create_version_spec.rb` spins up 5 real OS
threads (each with its own DB connection, tagged `:concurrency` so the
spec runs outside the normal transactional-fixture wrapper — see below)
hammering `CreateVersion` on the same document simultaneously, and asserts
version numbers 1–5 are each assigned exactly once, `current_version`
points at the version that actually committed last, and no partial/orphan
version row is left behind. The same pattern is used for
`Documents::CheckOut` (`spec/services/documents/check_out_spec.rb`) with 2
threads racing to check out the same document.

**A test-infrastructure detail this required:** RSpec's default
`use_transactional_fixtures` wraps every example in one outer transaction
on one connection, which real concurrent threads on separate connections
can't share — they'd just deadlock waiting on a lock the outer transaction
already holds, or the outer transaction's uncommitted writes wouldn't even
be visible to the other connections. Specs tagged `:concurrency` disable
transactional fixtures and use DatabaseCleaner instead, so threads get
real, separate, committed transactions — the only way to honestly
exercise a `SELECT ... FOR UPDATE` race.

That DatabaseCleaner strategy is `:deletion`, not the more common
`:truncation` — a real, non-obvious bug this project hit directly.
DatabaseCleaner's Postgres truncation strategy always runs `TRUNCATE ...
RESTART IDENTITY`, which resets every table's primary key sequence back
to 1 — globally, not scoped to the rows the concurrency example touched.
An unrelated, transactionally-wrapped example running later in the same
process could then get a freshly-created row whose id collided with an
object reference held by a still-earlier example, producing rare,
seed-dependent cross-example test failures (reproduced with a specific
`--seed`, not reliably on every run). `:deletion` (`DELETE FROM`, still
real per-row commits) gives the same real-transaction guarantee without
touching sequences.

## Background jobs

`DocumentVersions::ProcessFileJob` runs after every version is created
(`perform_later`, enqueued at the end of `Documents::Create` /
`Documents::CreateVersion`). It re-downloads the stored blob and
recomputes the SHA-256 checksum, byte size, and real content type
(`Marcel` again), then updates the version.

This looks redundant with the synchronous computation in
`Documents::InspectUpload` — it's deliberate defense in depth. The
synchronous pass validates and stores *good enough to already be correct*
metadata during the request (so an invalid upload is rejected immediately,
not accepted and fixed later); the job is the authoritative,
independently-verified source of truth, re-derived from what's actually
in storage. It's naturally **idempotent and safe to retry**: recomputing
from the same immutable blob always yields the same three values, and
`DocumentVersion#update!` is a no-op write if nothing changed — so
Active Job's default retry-on-failure behavior needs no special handling
here.

**Queue backend**: Active Job's `:async` adapter (in-process thread pool,
no external dependency) in development, `:test` (synchronous, assertable)
in the test environment. This is enough for a single-process app and for
this project's scope.

**Introducing Sidekiq + Redis in production** would mean:

1. Add `sidekiq` to the Gemfile and a `redis` service to
   `docker-compose.yml` / the production infra.
2. `config.active_job.queue_adapter = :sidekiq` (production only).
3. Mount `Sidekiq::Web` behind authentication for the dashboard.
4. No job code changes needed — `ProcessFileJob` is written against the
   Active Job interface, not against `:async` specifically.

## Testing strategy

RSpec, `FactoryBot` + `Faker` for data, `shoulda-matchers` for
validation/association one-liners, `pundit-matchers` for policy specs,
`database_cleaner-active_record` for the concurrency specs.

| Type | What it covers |
|---|---|
| Model (`spec/models`) | Validations, associations, scopes, enums, immutability guards. |
| Service (`spec/services`) | Each service's success path, failure/rollback paths, and (for `CreateVersion` / `CheckOut`) real concurrency. |
| Policy (`spec/policies`) | Every role combination per policy, plus each `Scope` class. |
| Job (`spec/jobs`) | Correct recomputation, idempotency, safe-to-retry on a missing record. |
| Request (`spec/requests`) | Full HTTP round-trip per endpoint: happy path, permission denials, validation errors, status codes. |
| Tenant isolation (`spec/requests/api/v1/tenant_isolation_spec.rb`) | Cross-cutting: org header mismatch, cross-org listing, cross-org ID guessing (client/matter/document/version), identical 404 payload for existing-but-foreign vs. truly nonexistent IDs. |

Run everything: `bundle exec rspec` (238 examples as of this writing).

## API documentation

Interactive Swagger UI at **`/api-docs`** once the server is running,
backed by a hand-written OpenAPI 3.0 spec at `swagger/v1/swagger.yaml`
(served via `rswag-api`, rendered via `rswag-ui`). Covers every endpoint:
auth requirements, the `X-Organization-Id` header, request/response
schemas and examples, multipart upload parameters, pagination `meta`
shape, and all documented error responses.

*(Why hand-written instead of generated from `rswag-specs` integration
tests: generating it would mean rewriting every request spec in rswag's
own DSL, which doubles the size of the request-spec suite for a
documentation artifact that changes rarely. A hand-written spec, kept next
to the routes it documents, is the more maintainable trade-off at this
project's size.)*

## Security considerations

- **Passwords**: `bcrypt` via `has_secure_password`; never stored or
  returned in plaintext; serializers never expose `password_digest`.
- **JWT**: signed (HS256) with a server-side secret, short expiry,
  `JWT::DecodeError` (and subclasses, e.g. expired/tampered) mapped
  centrally to `401`.
- **Strong parameters** everywhere; no `permit!`.
- **Mass assignment**: every write goes through explicit `.permit(...)`
  lists built from the request; nothing is bulk-assigned from raw params.
- **Tenant isolation**: see [Multi-tenancy](#multi-tenancy) — no
  `default_scope`, every lookup through `policy_scope`, generic 404s.
- **File type/size**: real-content sniffing (never the client header) and
  a hard size cap — see [Document versioning](#document-versioning).
- **Downloads**: streamed through the API controller after an explicit
  authorization check, not a redirect to a raw/signed Active Storage URL —
  see the note under [Trade-offs](#trade-offs) on why, and its limit.
- **Rate limiting**: Rack::Attack on login, by IP and by submitted email.
- **SQL injection**: no raw string interpolation into queries; the one
  hand-written `ILIKE` search query (document search) uses bound
  parameters and `sanitize_sql_like` for the wildcard term; audit-event
  matter/document scoping subqueries use bound parameters throughout.
- **Audit logging**: append-only (`AuditEvent` rejects update/destroy),
  records actor, organization, action, target, timestamp, IP, and user
  agent for every sensitive action listed in the spec.
- **Secure headers**: Rails' defaults for an API-only app (no CSRF token
  needed — there's no session/cookie auth to forge); `Rack::Cors`
  restricts origins via `ALLOWED_ORIGINS` in production.
- **Brakeman**: run as part of every phase of this project; zero warnings
  at time of writing (`bundle exec brakeman -q`).

## Trade-offs

- **File downloads are buffered through the app (`send_data`), not
  redirected to a signed Active Storage URL.** This keeps every byte of
  every download behind the app's own authorization check instead of
  trusting a URL's expiry as the only remaining guard — but it means the
  whole file is read into memory per download. Acceptable given the
  20MB cap this app enforces; a much larger file-size ceiling would call
  for streaming or a signed-URL redirect instead.
- **Pagy pinned to `9.4.0`, not the latest `43.x`.** Pagy's authors
  restarted its versioning at a much higher major version for a
  ground-up API rewrite; `43.x` ships with no bundled docs and an
  unfamiliar API. `9.4.0` is the last release on the well-documented,
  widely-known `Pagy::Backend`/`#pagy` API and is still a fully current,
  maintained release line.
- **OpenAPI spec is hand-written, not generated from specs** — see
  [API documentation](#api-documentation).
- **Search is a single `ILIKE`-based query, not full-text search
  (`tsvector`/`GIN`)**, per the spec's explicit instruction not to add
  Elasticsearch and to use "PostgreSQL search" for the first
  implementation. Fine at this data scale; a firm with millions of
  documents would want a `tsvector` column with a `GIN` index (see
  [Potential production improvements](#potential-production-improvements)).
- **No default_scope for soft-deletion or tenancy**, as required by the
  spec — the cost is that every controller/policy has to remember to
  scope explicitly (mitigated by routing all lookups through Pundit's
  `policy_scope`, so there's one convention to follow, not one per
  controller).

## Potential production improvements

- **Refresh tokens / revocation** — see [Authentication](#authentication).
- **Sidekiq + Redis** for background jobs — see [Background jobs](#background-jobs).
- **S3-compatible storage.** `config/storage.yml` already has a commented
  `amazon:` service block; switching is `config.active_storage.service =
  :amazon` in `config/environments/production.rb` plus credentials — no
  application code changes, since all file access already goes through
  Active Storage's abstraction.
- **Full-text search** via a `tsvector` column + `GIN` index (or a
  materialized search view joining document/matter/client) once
  `ILIKE` scans stop being fast enough.
- **Rate limiting backed by Redis** instead of Rack::Attack's in-memory
  store, so limits are enforced correctly across multiple app processes.
- **Structured request logging / APM** (e.g. tagging logs with
  `Current.request_id`, an error tracker) for production observability.
- **Virus/malware scanning** on uploaded files before they're accepted,
  in addition to the type/size checks already in place.

## Frontend

`docker compose up --build` also starts a minimal vanilla-JS test UI
(`frontend/`) at **http://localhost:8080** -- plain HTML/CSS/JS, no
Node/npm/build step/framework, served as static files by an `nginx:alpine`
container. It exists so the API can be clicked through instead of only
exercised via curl/Swagger, and covers every endpoint documented above:
auth, org switching, clients, matters (with member management), document
upload/versioning/checkout/download, search, and audit logs.

It is not part of the API's design (the spec this project follows
explicitly calls for an API only) -- see `frontend/README.md` for how
it's built, the seeded login credentials, and the one real constraint it
works around: there's no endpoint to create an organization or join one,
so a self-registered user can't do anything beyond `/me` through the UI;
log in with a seeded account instead.

The frontend also has an optional **Study Mode** (toggle top-right) that
turns real actions into interview-prep lessons grounded in this
repository's actual code -- see `frontend/README.md`'s own "Study Mode"
section for what it teaches, how the backend's `study_trace` response
metadata is gated (`STUDY_MODE_ENABLED`, on by default only in
`development`), and its security constraints.

## curl examples

```bash
BASE=http://localhost:3000

# 1. Login
curl -s -X POST "$BASE/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@harborview.example","password":"password123"}'
# => { "data": {...}, "meta": { "access_token": "eyJ..." } }

TOKEN="eyJ..."          # from the response above
ORG_ID="1"              # from GET /api/v1/me, or the seed data's organization id

# 2. Selecting an organization (every business request needs this header)
curl -s "$BASE/api/v1/me" \
  -H "Authorization: Bearer $TOKEN"
# then inspect meta.organizations for the id to use as X-Organization-Id

# 3. Creating a client
curl -s -X POST "$BASE/api/v1/clients" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{"client":{"name":"Acme Corp","reference_number":"C-0001"}}'

# 4. Creating a matter
curl -s -X POST "$BASE/api/v1/matters" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{"matter":{"client_id":"1","name":"Acquisition of WidgetCo","reference_number":"M-0001"}}'

# 5. Adding a matter member
curl -s -X POST "$BASE/api/v1/matters/1/members" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{"user_id":"2","role":"editor"}'

# 6. Uploading a document (multipart)
curl -s -X POST "$BASE/api/v1/matters/1/documents" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID" \
  -F "name=Purchase Agreement" \
  -F "document_type=contract" \
  -F "version_notes=first draft" \
  -F "file=@./agreement.pdf;type=application/pdf"

# 7. Creating a new version
curl -s -X POST "$BASE/api/v1/documents/1/versions" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID" \
  -F "notes=incorporated redlines" \
  -F "file=@./agreement_v2.pdf;type=application/pdf"

# 8. Downloading a version
curl -s -o downloaded.pdf "$BASE/api/v1/document_versions/1/download" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID"

# 9. Searching documents
curl -s "$BASE/api/v1/documents/search?q=purchase&document_type=contract" \
  -H "Authorization: Bearer $TOKEN" -H "X-Organization-Id: $ORG_ID"
```
