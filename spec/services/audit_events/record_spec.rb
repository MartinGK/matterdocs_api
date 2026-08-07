require "rails_helper"

RSpec.describe AuditEvents::Record do
  describe ".call" do
    subject(:event) do
      described_class.call(
        organization: organization,
        actor: actor,
        action: "user.logged_in",
        auditable: target,
        metadata: { foo: "bar" },
        request: request
      )
    end

    let(:organization) { create(:organization) }
    let(:actor) { create(:user) }
    let(:target) { create(:user) }
    let(:request) { instance_double(ActionDispatch::Request, remote_ip: "203.0.113.5", user_agent: "RSpec") }


    it "persists the event" do
      expect(event).to be_persisted
    end

    it "records the organization, actor, action, and auditable target" do
      expect(event).to have_attributes(
        organization: organization,
        actor: actor,
        action: "user.logged_in",
        auditable: target
      )
    end

    it "records metadata and request details" do
      expect(event.metadata).to eq("foo" => "bar")
      expect(event.ip_address.to_s).to eq("203.0.113.5")
      expect(event.user_agent).to eq("RSpec")
    end

    it "allows a nil actor for system-generated events" do
      event = described_class.call(
        organization: organization,
        action: "user.logged_in",
        auditable: target
      )

      expect(event.actor).to be_nil
    end
  end
end
