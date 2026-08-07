# Study Mode: an opt-in, non-production educational feature that annotates
# API responses with a static, hand-declared trace of which layers handled
# the request (see StudyMode::TraceRegistry). Two independent gates must
# both be true for any trace to be attached to a response:
#
#   1. StudyMode.enabled? -- an environment-level switch. On by default in
#      development; anywhere else (including test and production) it
#      requires STUDY_MODE_ENABLED=true to be set explicitly.
#   2. The request itself opts in with the `X-Study-Mode: true` header, so
#      the metadata never appears on ordinary API traffic even when the
#      environment allows it -- the frontend's normal (non-Study-Mode)
#      requests look identical to what this API returned before this
#      feature existed.
#
# The trace content is never derived from the call stack, ObjectSpace, or
# a dynamic constant/method lookup built from request input -- it is read
# from a plain Hash keyed by "controller_path#action_name" (see
# StudyMode::TraceRegistry), so there is no way for a request to make this
# code expose a class, file, or value that a human didn't already write
# into that Hash.
module StudyMode
  def self.enabled?
    Rails.env.development? || ActiveModel::Type::Boolean.new.cast(ENV["STUDY_MODE_ENABLED"]) == true
  end

  def self.requested?(request)
    enabled? && request.headers["X-Study-Mode"] == "true"
  end
end
