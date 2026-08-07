require_relative "boot"

require "rails"
# Only the frameworks this API actually uses.
require "active_model/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "active_storage/engine"
require "action_controller/railtie"

# Require the gems listed in Gemfile, including any gems
# you've limited to :test, :development, or :production.
Bundler.require(*Rails.groups)

module MatterdocsApi
  class Application < Rails::Application
    config.load_defaults 8.1

    config.autoload_lib(ignore: %w[assets tasks])

    # app/services and app/policies are autoloaded automatically since Rails
    # adds every top-level directory under app/ to the autoload paths.

    # API-only: skips session/cookie/flash middleware and view rendering.
    config.api_only = true

    config.time_zone = "UTC"

    config.active_job.queue_adapter = :async

    # Rate limiting (see config/initializers/rack_attack.rb).
    config.middleware.use Rack::Attack
  end
end
