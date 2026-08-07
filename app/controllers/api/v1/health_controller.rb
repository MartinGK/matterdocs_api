module Api
  module V1
    class HealthController < BaseController
      skip_before_action :authenticate_user!

      def show
        render json: { data: { status: "ok" } }, status: :ok
      end
    end
  end
end
