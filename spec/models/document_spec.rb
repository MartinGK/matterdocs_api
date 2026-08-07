require "rails_helper"

RSpec.describe Document, type: :model do
  subject { build(:document) }

  it { is_expected.to belong_to(:matter) }
  it { is_expected.to belong_to(:created_by).class_name("User") }
  it { is_expected.to belong_to(:current_version).class_name("DocumentVersion").optional }
  it { is_expected.to belong_to(:checked_out_by).class_name("User").optional }
  it { is_expected.to have_many(:document_versions).dependent(:destroy) }
  it { is_expected.to validate_presence_of(:name) }
  it { is_expected.to validate_presence_of(:document_type) }

  describe "soft deletion scopes" do
    it "separates kept and discarded documents" do
      kept = create(:document)
      deleted = create(:document, deleted_at: Time.current)

      expect(described_class.kept).to contain_exactly(kept)
      expect(described_class.discarded).to contain_exactly(deleted)
    end
  end

  describe "#deleted?" do
    it "reflects deleted_at" do
      expect(build(:document, deleted_at: Time.current)).to be_deleted
      expect(build(:document, deleted_at: nil)).not_to be_deleted
    end
  end

  describe "#checked_out?" do
    it "is true once a checked_out_by user is set" do
      document = build(:document, checked_out_by: create(:user))
      expect(document).to be_checked_out
    end

    it "is false otherwise" do
      expect(build(:document)).not_to be_checked_out
    end
  end
end
