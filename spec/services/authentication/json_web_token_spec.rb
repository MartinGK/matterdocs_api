require "rails_helper"

RSpec.describe Authentication::JsonWebToken do
  describe ".encode / .decode" do
    it "round-trips the user id" do
      token = described_class.encode(user_id: 42)
      payload = described_class.decode(token)

      expect(payload[:user_id]).to eq(42)
    end

    it "raises JWT::ExpiredSignature for an expired token" do
      token = described_class.encode(user_id: 42, exp: 1.hour.ago)

      expect { described_class.decode(token) }.to raise_error(JWT::ExpiredSignature)
    end

    it "raises JWT::DecodeError for a tampered token" do
      token = described_class.encode(user_id: 42)
      tampered = "#{token}garbage"

      expect { described_class.decode(tampered) }.to raise_error(JWT::DecodeError)
    end
  end
end
