# This file is copied to spec/ when you run 'rails generate rspec:install'
require 'spec_helper'
ENV['RAILS_ENV'] ||= 'test'
require_relative '../config/environment'
# Prevent database truncation if the environment is production
abort("The Rails environment is running in production mode!") if Rails.env.production?
# Uncomment the line below in case you have `--require rails_helper` in the `.rspec` file
# that will avoid rails generators crashing because migrations haven't been run yet
# return unless Rails.env.test?
require 'rspec/rails'
require 'pundit/matchers'
require 'database_cleaner/active_record'
# Add additional requires below this line. Rails is not loaded until this point!

# Requires supporting ruby files with custom matchers and macros, etc, in
# spec/support/ and its subdirectories. Files matching `spec/**/*_spec.rb` are
# run as spec files by default. This means that files in spec/support that end
# in _spec.rb will both be required and run as specs, causing the specs to be
# run twice. It is recommended that you do not name files matching this glob to
# end with _spec.rb. You can configure this pattern with the --pattern
# option on the command line or in ~/.rspec, .rspec or `.rspec-local`.
#
# The following line is provided for convenience purposes. It has the downside
# of increasing the boot-up time by auto-requiring all files in the support
# directory. Alternatively, in the individual `*_spec.rb` files, manually
# require only the support files necessary.
#
Rails.root.glob('spec/support/**/*.rb').sort_by(&:to_s).each { |f| require f }

# Ensures that the test database schema matches the current schema file.
# If there are pending migrations it will invoke `db:test:prepare` to
# recreate the test database by loading the schema.
# If you are not using ActiveRecord, you can remove these lines.
begin
  ActiveRecord::Migration.maintain_test_schema!
rescue ActiveRecord::PendingMigrationError => e
  abort e.to_s.strip
end
RSpec.configure do |config|
  # Remove this line if you're not using ActiveRecord or ActiveRecord fixtures
  config.fixture_paths = [
    Rails.root.join('spec/fixtures')
  ]

  # If you're not using ActiveRecord, or you'd prefer not to run each of your
  # examples within a transaction, remove the following line or assign false
  # instead of true.
  config.use_transactional_fixtures = true

  # You can uncomment this line to turn off ActiveRecord support entirely.
  # config.use_active_record = false

  # RSpec Rails uses metadata to mix in different behaviours to your tests,
  # for example enabling you to call `get` and `post` in request specs. e.g.:
  #
  #     RSpec.describe UsersController, type: :request do
  #       # ...
  #     end
  #
  # The different available types are documented in the features, such as in
  # https://rspec.info/features/8-0/rspec-rails
  #
  # You can also infer these behaviours automatically by location, e.g.
  # /spec/models would pull in the same behaviour as `type: :model` but this
  # behaviour is considered legacy and will be removed in a future version.
  #
  # To enable this behaviour uncomment the line below.
  # config.infer_spec_type_from_file_location!

  # Filter lines from Rails gems in backtraces.
  config.filter_rails_from_backtrace!
  # arbitrary gems may also be filtered via:
  # config.filter_gems_from_backtrace("gem name")

  config.include FactoryBot::Syntax::Methods
  config.include Pundit::Matchers
  config.include ActiveJob::TestHelper

  # Current (ActiveSupport::CurrentAttributes) is normally reset between
  # requests by the Rails executor. Model/policy specs that set it directly
  # (outside a request) don't go through that executor, so reset explicitly
  # to stop state leaking from one example into the next.
  config.after { Current.reset }

  # Concurrency specs spawn real threads with their own DB connections to
  # exercise pessimistic locking. Those threads can't participate in the
  # single wrapping transaction that `use_transactional_fixtures` gives
  # every other example (each thread would block waiting for a lock held by
  # the same outer transaction), so specs tagged `:concurrency` disable it
  # and fall back to DatabaseCleaner for just that example -- real commits,
  # real row locks.
  #
  # :deletion, not :truncation: DatabaseCleaner's Postgres truncation
  # strategy always runs `TRUNCATE ... RESTART IDENTITY`, which resets
  # every table's primary key sequence back to 1. That reset is global --
  # it isn't scoped to the rows this example touched -- so an unrelated,
  # transactionally-wrapped example running later in the same process can
  # get a freshly-created row whose id collides with an object reference
  # held by a still-earlier example, producing rare, seed-dependent
  # cross-example flakiness. :deletion (DELETE FROM, real per-row commits)
  # gives the same real-transaction guarantee without touching sequences.
  config.around(:each, :concurrency) do |example|
    self.use_transactional_tests = false
    DatabaseCleaner.strategy = :deletion
    DatabaseCleaner.cleaning { example.run }
    self.use_transactional_tests = true
  end
end
