module JsonHelpers
  def json_body
    JSON.parse(response.body, symbolize_names: true)
  end

  def auth_headers_for(user)
    token = Authentication::JsonWebToken.encode(user_id: user.id)
    { "Authorization" => "Bearer #{token}" }
  end
end

RSpec.configure do |config|
  config.include JsonHelpers, type: :request
end
