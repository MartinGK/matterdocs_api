# Consistent { data: ..., meta: ... } / { error: ... } JSON envelope for the
# whole API, per the response format documented in the README.
module Renderable
  extend ActiveSupport::Concern

  def render_resource(resource, serializer:, status: :ok, meta: nil)
    payload = { data: serializer.new(resource).as_json }
    payload[:meta] = meta if meta
    payload[:study_trace] = study_trace_payload if study_trace_payload
    render json: payload, status: status
  end

  def render_collection(resources, serializer:, status: :ok, meta: nil)
    payload = { data: resources.map { |resource| serializer.new(resource).as_json } }
    payload[:meta] = meta if meta
    payload[:study_trace] = study_trace_payload if study_trace_payload
    render json: payload, status: status
  end

  def render_error(code:, message:, status:, details: nil)
    error = { code: code, message: message }
    error[:details] = details if details
    render json: { error: error }, status: status
  end

  # Plain hash built from Pagy's own attributes -- avoids pagy's URL-building
  # helpers, which assume a named-route/view context this API doesn't have.
  def pagination_meta(pagy)
    {
      page: pagy.page,
      pages: pagy.pages,
      count: pagy.count,
      limit: pagy.vars[:limit]
    }
  end

  private

  # Only ever built from StudyMode::TraceRegistry's static Hash (see its
  # own comment for why that's what makes it safe to gate purely on a
  # client-sent header). `controller_path`/`action_name` are Rails' own
  # routing metadata, not client input, so the lookup key can't be steered
  # by the request. Memoized because render_resource/render_collection
  # each call this once per response, and StudyMode.requested? re-reads
  # request headers/env every time it's called.
  def study_trace_payload
    return @study_trace_payload if defined?(@study_trace_payload)

    @study_trace_payload =
      if StudyMode.requested?(request)
        steps = StudyMode::TraceRegistry.for("#{controller_path}##{action_name}")
        steps && { lesson_action: "#{controller_path}##{action_name}", steps: steps }
      end
  end
end
