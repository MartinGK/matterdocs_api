module MatterDocs
  # Custom domain errors that don't map cleanly onto Active Record or Pundit
  # exceptions. Each error knows its own HTTP status so ApplicationController
  # can translate it without a big case statement growing over time.
  module Errors
    class ApplicationError < StandardError
      def http_status
        :unprocessable_content
      end
    end

    class MatterNotOpenError < ApplicationError; end

    class DocumentCheckedOutError < ApplicationError
      def http_status
        :conflict
      end
    end

    class DocumentNotCheckedOutError < ApplicationError; end

    class NotCheckoutOwnerError < ApplicationError
      def http_status
        :forbidden
      end
    end

    class UnsupportedFileTypeError < ApplicationError
      def http_status
        :unsupported_media_type
      end
    end

    class FileTooLargeError < ApplicationError
      def http_status
        :payload_too_large
      end
    end

    class OrganizationNotSelectedError < ApplicationError
      def http_status
        :bad_request
      end
    end

    class OrganizationMismatchError < ApplicationError
      def http_status
        :forbidden
      end
    end

    class AuthenticationError < ApplicationError
      def http_status
        :unauthorized
      end
    end
  end
end
