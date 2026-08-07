require "rails_helper"

RSpec.describe Documents::SoftDelete do
  it "sets deleted_at and records a document.deleted audit event" do
    document = create(:document)
    actor = create(:user)

    described_class.call(document: document, actor: actor)

    expect(document.reload).to be_deleted
    expect(AuditEvent.where(action: "document.deleted", auditable: document)).to be_present
  end
end
