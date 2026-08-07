module OrganizationHelpers
  def tenant_headers_for(user, organization)
    auth_headers_for(user).merge("X-Organization-Id" => organization.id.to_s)
  end
end

RSpec.configure do |config|
  config.include OrganizationHelpers, type: :request
end
