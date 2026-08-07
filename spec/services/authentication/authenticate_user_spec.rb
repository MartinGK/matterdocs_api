require "rails_helper"

RSpec.describe Authentication::AuthenticateUser do
  describe ".call" do
    let!(:user) { create(:user, email: "lawyer@example.com", password: "correct-password") }

    it "returns the user for valid credentials" do
      result = described_class.call(email: "lawyer@example.com", password: "correct-password")
      expect(result).to eq(user)
    end

    it "is case-insensitive and whitespace-tolerant on email" do
      result = described_class.call(email: "  Lawyer@Example.com ", password: "correct-password")
      expect(result).to eq(user)
    end

    it "returns nil for an incorrect password" do
      result = described_class.call(email: "lawyer@example.com", password: "wrong-password")
      expect(result).to be_nil
    end

    it "returns nil for an unknown email" do
      result = described_class.call(email: "nobody@example.com", password: "correct-password")
      expect(result).to be_nil
    end

    it "returns nil for a deactivated user" do
      user.update!(active: false)
      result = described_class.call(email: "lawyer@example.com", password: "correct-password")
      expect(result).to be_nil
    end
  end
end
