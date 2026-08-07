module FileUploadHelpers
  # Rack::Test::UploadedFile behaves correctly both when passed straight
  # into a service (duck-types like ActionDispatch::Http::UploadedFile)
  # and when passed as a request-spec `params:` value (Rails' integration
  # session multipart-encodes it correctly, unlike a hand-built
  # ActionDispatch::Http::UploadedFile).
  def fixture_upload(name, content_type: "application/octet-stream")
    path = Rails.root.join("spec/fixtures/files/#{name}").to_s
    Rack::Test::UploadedFile.new(path, content_type)
  end
end

RSpec.configure do |config|
  config.include FileUploadHelpers
end
