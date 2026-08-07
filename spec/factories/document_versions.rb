FactoryBot.define do
  factory :document_version do
    document
    created_by factory: :user
    sequence(:version_number) { |n| n }
    notes { "Version notes" }
    checksum { "0" * 64 }
    file_size { 11 }
    content_type { "text/plain" }

    after(:build) do |version|
      version.file.attach(
        io: StringIO.new("hello world"),
        filename: "sample.txt",
        content_type: "text/plain"
      )
    end
  end
end
