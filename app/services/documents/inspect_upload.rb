module Documents
  # Sniffs the real content type from the file's bytes via Marcel (never
  # trusts the client-supplied multipart Content-Type header), and
  # validates it against the supported list and the max upload size before
  # anything is persisted.
  class InspectUpload
    Result = Struct.new(:content_type, :byte_size, :checksum, keyword_init: true)

    def self.call(...)
      new(...).call
    end

    def initialize(uploaded_file)
      @uploaded_file = uploaded_file
    end

    def call
      content_type = detect_content_type
      unless DocumentVersion::ALLOWED_CONTENT_TYPES.include?(content_type)
        raise MatterDocs::Errors::UnsupportedFileTypeError, "#{content_type} is not a supported file type"
      end

      byte_size = @uploaded_file.size
      if byte_size > DocumentVersion::MAX_FILE_SIZE_BYTES
        limit_mb = DocumentVersion::MAX_FILE_SIZE_BYTES / 1.megabyte
        raise MatterDocs::Errors::FileTooLargeError, "File exceeds the #{limit_mb}MB limit"
      end

      Result.new(content_type: content_type, byte_size: byte_size, checksum: compute_checksum)
    end

    private

    def detect_content_type
      type = Marcel::MimeType.for(@uploaded_file, name: @uploaded_file.original_filename)
      @uploaded_file.rewind
      type
    end

    def compute_checksum
      digest = Digest::SHA256.new
      @uploaded_file.rewind

      loop do
        chunk = @uploaded_file.read(5.megabytes)
        break if chunk.nil?

        digest << chunk
      end

      @uploaded_file.rewind
      digest.hexdigest
    end
  end
end
