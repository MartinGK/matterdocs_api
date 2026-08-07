require "rails_helper"

RSpec.describe Matters::Close do
  let(:matter) { create(:matter, status: :open) }
  let(:actor) { create(:user) }

  it "closes the matter and stamps closed_at" do
    described_class.call(matter: matter, actor: actor)

    expect(matter.reload).to be_closed
    expect(matter.closed_at).to be_present
  end

  it "records a matter.updated audit event" do
    described_class.call(matter: matter, actor: actor)

    event = AuditEvent.find_by(action: "matter.updated", auditable: matter)
    expect(event.metadata).to eq("change" => "closed")
  end
end
