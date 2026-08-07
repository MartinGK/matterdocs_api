class Rack::Attack
  # Cache store backing the throttle counters. The default MemoryStore is
  # fine for a single-process dev/test setup; swap for a Redis store (via
  # Rack::Attack::Cache#store=) once running multiple app processes.
  Rack::Attack.cache.store = ActiveSupport::Cache::MemoryStore.new

  # Throttle login attempts per IP to blunt password-guessing/brute force.
  throttle("logins/ip", limit: 5, period: 20.seconds) do |req|
    req.ip if req.path == "/api/v1/auth/login" && req.post?
  end

  # Throttle login attempts per submitted email so distributed attempts
  # against one account are limited even from different IPs.
  throttle("logins/email", limit: 5, period: 1.minute) do |req|
    if req.path == "/api/v1/auth/login" && req.post?
      req.params["email"].to_s.downcase.presence
    end
  end

  self.throttled_responder = lambda do |request|
    match_data = request.env["rack.attack.match_data"]
    retry_after = match_data ? match_data[:period] : 60

    [
      429,
      { "Content-Type" => "application/json", "Retry-After" => retry_after.to_s },
      [ { error: { code: "rate_limited", message: "Too many requests, please try again later" } }.to_json ]
    ]
  end
end
