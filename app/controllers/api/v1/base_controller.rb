module Api
  module V1
    # Every versioned API endpoint requires a valid access token by
    # default. Public endpoints (health, register, login) skip it
    # explicitly with `skip_before_action :authenticate_user!`.
    class BaseController < ApplicationController
      include Authenticatable
    end
  end
end
