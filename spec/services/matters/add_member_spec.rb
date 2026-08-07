require "rails_helper"

RSpec.describe Matters::AddMember do
  let(:organization) { create(:organization) }
  let(:matter) { create(:matter, client: create(:client, organization: organization)) }
  let(:actor) { create(:user) }
  let(:new_member) { create(:user) }

  before do
    create(:membership, user: new_member, organization: organization)
  end

  it "creates a matter membership with the given role" do
    membership = described_class.call(matter: matter, user: new_member, role: :editor, actor: actor)

    expect(membership).to be_persisted
    expect(membership.matter).to eq(matter)
    expect(membership.user).to eq(new_member)
    expect(membership).to be_editor
  end

  it "records a matter.member_added audit event" do
    described_class.call(matter: matter, user: new_member, role: :editor, actor: actor)

    event = AuditEvent.find_by(action: "matter.member_added", auditable: matter)
    expect(event.metadata).to eq("user_id" => new_member.id, "role" => "editor")
  end
end
