require "rails_helper"

RSpec.describe AuditEvent, type: :model do
  subject { build(:audit_event) }

  it { is_expected.to belong_to(:organization) }
  it { is_expected.to belong_to(:actor).class_name("User").optional }
  it { is_expected.to belong_to(:auditable) }
  it { is_expected.to validate_presence_of(:action) }

  it "is append-only: updates are rejected" do
    event = create(:audit_event)
    event.action = "document.deleted"

    expect { event.save }.to raise_error(ActiveRecord::ReadOnlyRecord)
  end

  it "is append-only: destruction is rejected" do
    event = create(:audit_event)

    expect { event.destroy }.to raise_error(ActiveRecord::ReadOnlyRecord)
  end

  describe ".for_matter" do
    it "collects events for the matter itself, its memberships, documents, and versions" do
      organization = create(:organization)
      matter = create(:matter, client: create(:client, organization: organization))
      other_matter = create(:matter, client: create(:client, organization: organization))
      document = create(:document, matter: matter)
      version = create(:document_version, document: document)
      membership = create(:matter_membership, matter: matter, user: create(:user))

      matter_event = create(:audit_event, organization: organization, auditable: matter, action: "matter.created")
      document_event = create(:audit_event, organization: organization, auditable: document, action: "document.created")
      version_event = create(:audit_event, organization: organization, auditable: version, action: "document.version_created")
      membership_event = create(
        :audit_event, organization: organization, auditable: membership, action: "matter.member_added"
      )
      create(:audit_event, organization: organization, auditable: other_matter, action: "matter.created")

      expect(described_class.for_matter(matter)).to contain_exactly(
        matter_event, document_event, version_event, membership_event
      )
    end
  end

  describe ".for_document" do
    it "collects events for the document and its versions only" do
      matter = create(:matter)
      document = create(:document, matter: matter)
      other_document = create(:document, matter: matter)
      version = create(:document_version, document: document)

      document_event = create(:audit_event, organization: matter.organization, auditable: document)
      version_event = create(:audit_event, organization: matter.organization, auditable: version)
      create(:audit_event, organization: matter.organization, auditable: other_document)

      expect(described_class.for_document(document)).to contain_exactly(document_event, version_event)
    end
  end
end
