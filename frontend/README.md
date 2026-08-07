# MatterDocs frontend

A minimal test/demo UI for the [MatterDocs API](../README.md). Plain
HTML/CSS/JavaScript -- no Node, no npm, no build step, no framework. ES
modules are loaded directly by the browser (`<script type="module">`) and
talk to the API with `fetch`.

It exists so the API can be clicked through instead of only exercised via
curl or the Swagger UI at `/api-docs`. It is **not** meant to be a
polished product UI -- it's a functional harness that touches every
endpoint the API exposes.

## Running it

From the repo root:

```bash
docker compose up --build
docker compose exec app bin/rails db:prepare   # first time only, if you haven't already
```

Then open **http://localhost:8080**.

(The API itself is at `http://localhost:3000`; this frontend calls it
cross-origin, which works out of the box since the API's CORS config
defaults to allowing any origin in development.)

## Logging in

There is no self-service way to create or join an organization through
this API -- registration only creates a user account. To see the full
app, log in with one of the seeded development accounts (from
`db/seeds.rb`, organization "Harborview Legal Partners"):

| Email | Password | Organization role |
|---|---|---|
| `admin@harborview.example` | `password123` | admin |
| `lawyer1@harborview.example` | `password123` | lawyer |
| `lawyer2@harborview.example` | `password123` | lawyer |
| `assistant@harborview.example` | `password123` | assistant |

The login screen has "Use" buttons that fill these in for you. If you
register a brand-new account instead, you'll land on a "no organization"
screen explaining why nothing else works for that account -- that's
expected, not a bug.

## How it's put together

- `js/api.js` is the only module that calls `fetch()`. It centralizes
  auth/organization header injection, JSON vs. multipart request bodies,
  and turns the API's `{error:{code,message,details}}` shape into
  something the UI can render (a `describeError()` copy table, plus
  field-level errors handled separately by `components/form_errors.js`).
  Start here if you want to see every endpoint the frontend calls.
- `js/state.js` holds the session (token, user, organizations, selected
  org) in memory + `localStorage`.
- `js/router.js` is a small hash-based router (`#/matters/42`) -- there's
  no server-side routing, so nginx never needs to know about app routes.
- `js/views/*.js` are one module per screen; most of the CRUD screens
  follow the same shape (filter form, table, create/edit panel).
- Access tokens expire after 15 minutes and there's no refresh endpoint
  by design (see the root README's Authentication section) -- the app
  handles this by reacting to any `401` globally (clears the session,
  redirects to login with an "expired" message) rather than trying to
  refresh silently.

## Study Mode

A toggle in the top-right corner ("Study Mode: ON/OFF") turns this app
into an interview-prep tool for a ~5-years-experience Ruby/Rails
interview, without changing anything about how the app itself behaves.
With it off, this is just the frontend described above. With it on,
performing a real, supported action (creating a matter, uploading a
document version, checking a document out, ...) opens a side panel
explaining the *actual* backend flow that request just went through --
grounded in this repository's real files, class names, and behavior, not
generic Rails trivia.

### Educational goals

Teach reasoning about *why* this codebase is built the way it is --
service objects, Pundit policies, pessimistic locking, tenant scoping --
not memorized trivia. Every explanation is required to cover four things:
what happens, why it was designed that way, what the alternative would
be, and what could go wrong.

### The three modes

- **Learn** -- everything expanded: the request, the execution flow, the
  relevant files, the SQL, and the design rationale.
- **Interview** -- multiple-choice and free-text interview questions per
  lesson, answer hidden until you reveal it (after writing/selecting your
  own answer), then a self-assessment ("I knew this" / "Needs review" /
  "I guessed").
- **Debug** -- a handful of lessons include a realistic bug scenario
  (an authorization hole, a race condition, a tenant-isolation leak, an
  N+1 query) with hints, a suggested investigation, and a reveal-only
  explanation + example fix. These are guided simulations, not automatic
  code mutations -- Debug Mode never edits this repository's source.

### Supported lessons

Authentication and login &middot; Selecting an organization &middot;
Creating a client &middot; Creating a Matter &middot; Adding a Matter
member &middot; Uploading a document &middot; Creating a document
version (the deepest lesson -- pessimistic locking and the concurrency
visual) &middot; Searching documents &middot; Downloading a document
&middot; Document checkout and check-in.

### How traces are generated

Every important write/read in the API goes through `Renderable`'s
`render_resource`/`render_collection` helpers, which optionally attach a
`study_trace` field to the JSON envelope:

```json
{ "data": { ... }, "study_trace": { "lesson_action": "api/v1/matters#create", "steps": [ ... ] } }
```

The trace is never generated by inspecting the call stack, `ObjectSpace`,
or a dynamic constant/method lookup built from request input. It's read
from a plain, hand-written Hash in `app/lib/study_mode/trace_registry.rb`,
keyed by `"controller_path#action_name"` -- Rails' own routing metadata,
not client-controlled. If a step isn't explicitly written into that Hash,
it can never appear in a response, for any request, ever.

On the frontend, `js/api.js`'s single `request()` function is the only
place `fetch()` is ever called -- it's instrumented once to emit a
redacted `{method, path, requestHeaders, requestBody, status,
responseBody, studyTrace, durationMs, timestamp}` event via
`onApiActivity()` for every call. `js/study/registry.js` maps
`(method, path)` to a lesson id; `js/study/panel_controller.js` is the one
file that wires the two together into `openLesson()`. Every lesson
content file and every UI component stays decoupled from *how* it got
opened.

### How to enable backend trace metadata

Two independent gates must both be true, or no `study_trace` is ever
attached:

1. **Environment**: `StudyMode.enabled?` (`app/lib/study_mode.rb`) is
   `true` automatically in `development`; anywhere else (including
   `test` and `production`) it requires `STUDY_MODE_ENABLED=true` set
   explicitly.
2. **Request opt-in**: the request itself must send `X-Study-Mode: true`
   -- the frontend only sends this when the Study Mode toggle is on, so
   ordinary API traffic never carries it.

The app's normal behavior (response shape, status codes, authentication,
authorization) is identical whether or not Study Mode is enabled or
requested -- see `spec/requests/api/v1/study_mode_spec.rb`.

### Security restrictions

Study Mode cannot bypass authentication, authorization, or tenant
isolation -- the trace is only ever attached *after* a request has
already succeeded through the real `authenticate_user!` /
`policy_scope` / `authorize` chain, from data those checks already
computed. Concretely, Study Mode never:

- Exposes raw passwords, password digests, or full JWTs (JWTs shown in
  the UI are truncated: `eyJhbGciOi...••••••...x7K2`).
- Exposes environment variables, secrets, or credentials.
- Exposes absolute server filesystem paths -- every file reference is a
  short, repo-relative string written by hand into
  `trace_registry.rb`/`lessons/*.js`.
- Executes arbitrary Ruby, evaluates a dynamic constant, or reads an
  arbitrary file -- the trace is a static Hash literal, full stop.
- Attaches trace data unless both the environment and the request opt in
  (see above).
- Enables a `study_trace` in `production` without `STUDY_MODE_ENABLED=true`
  set explicitly by whoever operates that deployment.

### How progress is stored

Client-side only, in `localStorage` (`js/study/progress.js`) -- lessons
completed, challenges completed, per-question answers/self-assessments,
and per-topic correct/incorrect counts (used for the "topics needing
review" list). There's no backend table for this by design: it's
per-browser study bookkeeping, not application data. It is never sent
anywhere, and it is not proof of real-world experience -- just a personal
study log.

### How to add a new lesson

1. Create `frontend/js/study/lessons/your_lesson.js` exporting a
   `lesson` object -- see the shape documented at the top of
   `frontend/js/study/lessons/index.js`. Base every claim on the actual
   repository code (routes, controllers, policies, services, models),
   not generic Rails knowledge.
2. Register it in `frontend/js/study/lessons/index.js`'s `LESSONS` array.
3. If it's triggered by a real API call, add a `{method, pattern,
   lessonId}` entry to `frontend/js/study/registry.js`. If it isn't
   (like organization selection), trigger it explicitly from the
   relevant view/state event -- see `study/panel_controller.js`.
4. (Optional) add a live backend trace: add a
   `"controller_path#action"` entry to
   `app/lib/study_mode/trace_registry.rb` with real step-by-step data.
   Without this, the panel falls back to the lesson's own static `flow`.
5. Add/extend a `frontend/test/study_lessons.test.js`-style assertion if
   your lesson introduces a new shape requirement.

### How to associate a frontend action with a lesson

Nothing in the view files (`js/views/*.js`) needs to change -- the
association is entirely route-based, in `study/registry.js`, driven by
the same `(method, path)` every `Api.*` call in `js/api.js` already uses.
Adding a new lesson for an existing endpoint is a one-line addition
there; it never requires touching the view that calls it.

### Testing

```bash
# Backend (from the repo root, inside the app container):
docker compose exec -e RAILS_ENV=test -e DATABASE_NAME=matterdocs_api_test app \
  bundle exec rspec spec/requests/api/v1/study_mode_spec.rb

# Frontend (from frontend/, no Docker/npm/build step needed -- Node's
# built-in test runner, matching this app's zero-dependency philosophy):
cd frontend && node --test test/*.test.js
```

Frontend tests cover: the toggle, request/response capture and secret
redaction, the route&rarr;lesson registry, lesson content integrity
(every lesson has valid questions/explanations/relevant files), and
learning-progress persistence. They deliberately don't use a DOM testing
library (jsdom or similar) -- consistent with this frontend having zero
npm dependencies today -- so `study_panel.js`'s actual rendering/event
wiring is covered by manual browser verification instead of an automated
DOM test; see the routine below for how to do that yourself.

## How to study with this application

1. Turn on Study Mode and switch to **Interview Mode**.
2. Before performing an action, predict the request lifecycle out loud.
3. Perform the real action.
4. Explain the flow yourself, without reading the panel's explanation.
5. Compare your explanation against the panel's.
6. Open the relevant files it points at.
7. Attempt the practical challenge.
8. Run the tests relevant to what you just touched.
9. Explain the technical decision out loud, one more time, as if in an
   interview.
