require "rails_helper"

RSpec.describe Documents::InspectUpload do
  describe ".call" do
    it "detects the real content type from file bytes, not the client-supplied header" do
      # sample.pdf really does start with a %PDF- header, but the client
      # claims it's plain text -- the detected type must win.
      upload = fixture_upload("sample.pdf", content_type: "text/plain")

      result = described_class.call(upload)

      expect(result.content_type).to eq("application/pdf")
    end

    it "computes a SHA-256 checksum and byte size" do
      upload = fixture_upload("sample.txt", content_type: "text/plain")

      result = described_class.call(upload)

      expect(result.checksum).to match(/\A[0-9a-f]{64}\z/)
      expect(result.byte_size).to eq(File.size(Rails.root.join("spec/fixtures/files/sample.txt")))
    end

    it "rejects unsupported file types" do
      upload = fixture_upload("malicious.exe", content_type: "application/octet-stream")

      expect { described_class.call(upload) }.to raise_error(MatterDocs::Errors::UnsupportedFileTypeError)
    end

    it "rejects files over the configured size limit" do
      upload = fixture_upload("sample.pdf", content_type: "application/pdf")
      allow(upload).to receive(:size).and_return(DocumentVersion::MAX_FILE_SIZE_BYTES + 1)

      expect { described_class.call(upload) }.to raise_error(MatterDocs::Errors::FileTooLargeError)
    end
  end
end
