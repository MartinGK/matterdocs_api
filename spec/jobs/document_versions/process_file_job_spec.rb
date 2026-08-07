require "rails_helper"

RSpec.describe DocumentVersions::ProcessFileJob, type: :job do
  let(:version) do
    create(:document_version, checksum: "0" * 64, file_size: 1, content_type: "application/octet-stream").tap do |dv|
      dv.file.attach(
        io: File.open(Rails.root.join("spec/fixtures/files/sample.pdf")),
        filename: "sample.pdf",
        content_type: "application/octet-stream" # deliberately wrong, to prove the job corrects it
      )
    end
  end

  it "recomputes checksum, file size, and the real content type from the stored file" do
    expected_checksum = Digest::SHA256.file(Rails.root.join("spec/fixtures/files/sample.pdf")).hexdigest
    expected_size = File.size(Rails.root.join("spec/fixtures/files/sample.pdf"))

    described_class.perform_now(version.id)

    version.reload
    expect(version.checksum).to eq(expected_checksum)
    expect(version.file_size).to eq(expected_size)
    expect(version.content_type).to eq("application/pdf")
  end

  it "is a no-op if the version no longer exists (safe to retry after deletion)" do
    missing_id = version.id
    version.destroy

    expect { described_class.perform_now(missing_id) }.not_to raise_error
  end

  it "produces the same result when run twice (idempotent)" do
    described_class.perform_now(version.id)
    first_pass = version.reload.attributes.slice("checksum", "file_size", "content_type")

    described_class.perform_now(version.id)
    second_pass = version.reload.attributes.slice("checksum", "file_size", "content_type")

    expect(second_pass).to eq(first_pass)
  end
end
