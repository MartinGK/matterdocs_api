source "https://rubygems.org"

ruby "3.4.7"

# Core framework
gem "rails", "8.1.3.1"
gem "pg", "1.5.9"
gem "puma", "8.0.2"
gem "bootsnap", "1.24.6", require: false
gem "ostruct", "0.6.3" # transitive dep of rswag-ui; pinned ahead of Ruby 3.5 removing it from default gems

# Authentication / passwords
gem "bcrypt", "3.1.22"
gem "jwt", "3.2.0"

# Authorization
gem "pundit", "2.5.2"

# Pagination
# Pinned to the last release on Pagy's classic Backend/Frontend API
# (v43+ is a from-scratch rewrite with a different, less-documented API).
gem "pagy", "43.6.2"

# Rate limiting / abuse protection
gem "rack-attack", "6.8.0"

# CORS (API consumed by external clients)
gem "rack-cors", "3.0.0"

# OpenAPI / Swagger documentation
gem "rswag-api", "2.17.0"
gem "rswag-ui", "2.17.0"

# Environment variables for local development
gem "dotenv-rails", "3.2.0", groups: %i[development test]

group :development, :test do
  gem "debug", platforms: %i[ mri windows ], require: "debug/prelude"
  gem "bundler-audit", "0.9.2", require: false
  gem "brakeman", "7.1.1", require: false
  gem "rubocop-rails-omakase", "1.1.0", require: false
  gem "rubocop-rspec", "3.10.2", require: false
  gem "rspec-rails", "8.0.4"
  gem "factory_bot_rails", "6.5.1"
  gem "faker", "3.8.0"
  gem "rswag-specs", "2.17.0"
end

group :test do
  gem "shoulda-matchers", "6.4.0"
  gem "database_cleaner-active_record", "2.2.0"
  gem "pundit-matchers", "4.0.0"
end
