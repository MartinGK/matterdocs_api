require "rails_helper"

RSpec.describe Matters::Create do
  let(:client_record) { create(:client) }
  let(:actor) { create(:user) }

  before do
    create(:membership, user: actor, organization: client_record.organization, role: :lawyer)
  end

  it "creates the matter under the given client" do
    matter = described_class.call(
      client: client_record,
      attributes: { name: "New Matter", reference_number: "M-1000" },
      actor: actor
    )

    expect(matter).to be_persisted
    expect(matter.client).to eq(client_record)
    expect(matter.organization).to eq(client_record.organization)
    expect(matter).to be_open
  end

  it "makes the creator an owner of the matter" do
    matter = described_class.call(
      client: client_record,
      attributes: { name: "New Matter", reference_number: "M-1000" },
      actor: actor
    )

    membership = matter.matter_memberships.find_by(user: actor)
    expect(membership).to be_owner
  end

  it "records a matter.created audit event" do
    matter = described_class.call(
      client: client_record,
      attributes: { name: "New Matter", reference_number: "M-1000" },
      actor: actor
    )

    event = AuditEvent.find_by(action: "matter.created", auditable: matter)
    expect(event).to have_attributes(organization: client_record.organization, actor: actor)
  end

  it "rolls back the matter and membership together when attributes are invalid" do
    expect {
      described_class.call(client: client_record, attributes: { name: "" }, actor: actor)
    }.to raise_error(ActiveRecord::RecordInvalid)

    expect(Matter.count).to eq(0)
    expect(MatterMembership.count).to eq(0)
  end
end
