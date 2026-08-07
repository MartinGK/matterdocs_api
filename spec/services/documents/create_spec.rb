require "rails_helper"

RSpec.describe Documents::Create do
  let(:matter) { create(:matter, status: :open) }
  let(:actor) { create(:user) }

  def call(file: fixture_upload("sample.pdf", content_type: "application/pdf"))
    described_class.call(
      matter: matter,
      actor: actor,
      name: "Purchase Agreement",
      document_type: "contract",
      file: file,
      version_notes: "first draft"
    )
  end

  it "creates the document and its first version" do
    document = call

    expect(document).to be_persisted
    expect(document.document_versions.count).to eq(1)
    version = document.document_versions.first
    expect(version.version_number).to eq(1)
    expect(version.content_type).to eq("application/pdf")
    expect(document.current_version).to eq(version)
  end

  it "records document.created and document.version_created audit events" do
    document = call

    expect(AuditEvent.where(action: "document.created", auditable: document)).to be_present
    version = document.document_versions.first
    expect(AuditEvent.where(action: "document.version_created", auditable: version)).to be_present
  end

  it "enqueues the file processing job" do
    expect { call }.to have_enqueued_job(DocumentVersions::ProcessFileJob)
  end

  it "rejects documents for a closed matter" do
    matter.update!(status: :closed)

    expect { call }.to raise_error(MatterDocs::Errors::MatterNotOpenError)
    expect(Document.count).to eq(0)
  end

  it "rejects an unsupported file type and creates nothing" do
    expect {
      call(file: fixture_upload("malicious.exe", content_type: "application/octet-stream"))
    }.to raise_error(MatterDocs::Errors::UnsupportedFileTypeError)

    expect(Document.count).to eq(0)
  end
end
