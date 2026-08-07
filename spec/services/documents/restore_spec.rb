require "rails_helper"

RSpec.describe Documents::Restore do
  it "clears deleted_at and records a document.restored audit event" do
    document = create(:document, deleted_at: Time.current)
    actor = create(:user)

    described_class.call(document: document, actor: actor)

    expect(document.reload).not_to be_deleted
    expect(AuditEvent.where(action: "document.restored", auditable: document)).to be_present
  end
end
