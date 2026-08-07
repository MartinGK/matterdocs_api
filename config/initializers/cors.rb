# Be sure to restart your server when you modify this file.

# This API is meant to be consumed by external client apps, so origin is
# permissive by default; restrict via ALLOWED_ORIGINS in production.
Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    origins ENV.fetch("ALLOWED_ORIGINS", "*").split(",")

    resource "/api/*",
      headers: :any,
      methods: %i[get post patch put delete options],
      expose: %w[X-Request-Id]
  end
end
