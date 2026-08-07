# Base controller for the whole app. Centralizes error handling so
# individual controllers stay thin and never rescue exceptions themselves.
class ApplicationController < ActionController::API
  include Renderable

  rescue_from ActiveRecord::RecordNotFound, with: :handle_not_found
  rescue_from ActiveRecord::RecordInvalid, with: :handle_record_invalid
  rescue_from ActionController::ParameterMissing, with: :handle_parameter_missing
  rescue_from MatterDocs::Errors::ApplicationError, with: :handle_domain_error
  rescue_from Pundit::NotAuthorizedError, with: :handle_forbidden
  rescue_from JWT::DecodeError, with: :handle_unauthorized
  rescue_from MatterDocs::Errors::AuthenticationError, with: :handle_unauthorized

  private

  # Not found responses are deliberately generic: they must not reveal
  # whether a record exists at all, only that it isn't visible/found for
  # this request (this is what prevents cross-tenant ID enumeration).
  def handle_not_found
    render_error(
      code: "not_found",
      message: "The requested resource could not be found",
      status: :not_found
    )
  end

  def handle_record_invalid(exception)
    render_error(
      code: "validation_error",
      message: "The request could not be processed",
      status: :unprocessable_content,
      details: exception.record.errors.to_hash(true)
    )
  end

  def handle_parameter_missing(exception)
    render_error(
      code: "validation_error",
      message: "The request could not be processed",
      status: :bad_request,
      details: { exception.param => [ "is required" ] }
    )
  end

  def handle_domain_error(exception)
    render_error(
      code: exception.class.name.demodulize.underscore.delete_suffix("_error"),
      message: exception.message,
      status: exception.http_status
    )
  end

  def handle_forbidden
    render_error(
      code: "forbidden",
      message: "You do not have permission to perform this action",
      status: :forbidden
    )
  end

  def handle_unauthorized
    render_error(
      code: "unauthorized",
      message: "Authentication credentials are missing or invalid",
      status: :unauthorized
    )
  end
end
