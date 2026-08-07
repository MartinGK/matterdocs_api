class DocumentVersion < ApplicationRecord
  # Real content type is sniffed from file bytes (see Documents::InspectUpload) --
  # never trusted from the client-supplied upload Content-Type header.
  ALLOWED_CONTENT_TYPES = %w[
    application/pdf
    application/msword
    application/vnd.openxmlformats-officedocument.wordprocessingml.document
    text/plain
    application/vnd.ms-excel
    application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
    image/png
    image/jpeg
  ].freeze

  MAX_FILE_SIZE_BYTES = ENV.fetch("MAX_UPLOAD_SIZE_MB", "20").to_i.megabytes

  # Attributes that make a version what it is are immutable once created.
  # checksum/file_size/content_type are the exception: DocumentVersions::ProcessFileJob
  # legitimately (re)computes them from the stored file after creation.
  IMMUTABLE_ATTRIBUTES = %w[document_id created_by_id version_number notes].freeze

  belongs_to :document
  belongs_to :created_by, class_name: "User"
  has_one_attached :file

  validates :version_number, presence: true, uniqueness: { scope: :document_id }
  validates :checksum, presence: true
  validates :file_size, presence: true
  validates :content_type, presence: true

  before_update :prevent_immutable_attribute_changes

  private

  def prevent_immutable_attribute_changes
    return if (IMMUTABLE_ATTRIBUTES & changed).empty?

    raise ActiveRecord::ReadOnlyRecord, "document versions are immutable except for file metadata"
  end
end
