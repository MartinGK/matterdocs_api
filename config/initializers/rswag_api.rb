Rswag::Api.configure do |c|
  # Directory containing the hand-written OpenAPI spec (swagger/v1/swagger.yaml).
  c.openapi_root = Rails.root.join("swagger").to_s
end
