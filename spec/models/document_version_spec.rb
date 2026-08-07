require "rails_helper"

RSpec.describe DocumentVersion, type: :model do
  subject { build(:document_version) }

  it { is_expected.to belong_to(:document) }
  it { is_expected.to belong_to(:created_by).class_name("User") }
  it { is_expected.to validate_presence_of(:version_number) }
  it { is_expected.to validate_presence_of(:checksum) }
  it { is_expected.to validate_presence_of(:file_size) }
  it { is_expected.to validate_presence_of(:content_type) }

  it "has an attached file" do
    expect(create(:document_version).file).to be_attached
  end

  it "enforces one version_number per document" do
    document = create(:document)
    create(:document_version, document: document, version_number: 1)

    duplicate = build(:document_version, document: document, version_number: 1)

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:version_number]).to be_present
  end

  it "allows the same version_number across different documents" do
    create(:document_version, document: create(:document), version_number: 1)

    other = build(:document_version, document: create(:document), version_number: 1)

    expect(other).to be_valid
  end

  describe "immutability" do
    it "rejects changes to version_number" do
      version = create(:document_version)
      version.version_number = 999

      expect { version.save }.to raise_error(ActiveRecord::ReadOnlyRecord)
    end

    it "rejects changes to notes" do
      version = create(:document_version)
      version.notes = "changed after the fact"

      expect { version.save }.to raise_error(ActiveRecord::ReadOnlyRecord)
    end

    it "rejects changes to document_id" do
      version = create(:document_version)
      other_document = create(:document)
      version.document_id = other_document.id

      expect { version.save }.to raise_error(ActiveRecord::ReadOnlyRecord)
    end

    it "allows updating checksum, file_size, and content_type" do
      version = create(:document_version)

      expect {
        version.update!(checksum: "a" * 64, file_size: 999, content_type: "application/pdf")
      }.not_to raise_error
    end
  end
end
