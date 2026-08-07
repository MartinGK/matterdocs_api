module Api
  module V1
    module Auth
      class RegistrationsController < BaseController
        skip_before_action :authenticate_user!

        def create
          user = User.create!(registration_params)
          token = ::Authentication::JsonWebToken.encode(user_id: user.id)
          render_resource(user, serializer: UserSerializer, status: :created, meta: { access_token: token })
        end

        private

        def registration_params
          params.require(:user).permit(:email, :password, :password_confirmation, :first_name, :last_name)
        end
      end
    end
  end
end
