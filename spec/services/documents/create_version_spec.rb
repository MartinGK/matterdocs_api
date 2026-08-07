require "rails_helper"

RSpec.describe Documents::CreateVersion do
  let(:matter) { create(:matter, status: :open) }
  let(:document) { create(:document, matter: matter) }
  let(:actor) { create(:user) }

  def call(file: fixture_upload("sample.pdf", content_type: "application/pdf"), notes: nil, actor: self.actor)
    described_class.call(document: document, actor: actor, file: file, notes: notes)
  end

  it "creates version 1 for a document with no versions yet" do
    version = call

    expect(version.version_number).to eq(1)
    expect(document.reload.current_version).to eq(version)
  end

  it "increments the version number for each subsequent version" do
    call
    second = call

    expect(second.version_number).to eq(2)
    expect(document.reload.current_version).to eq(second)
  end

  it "records a document.version_created audit event" do
    version = call

    expect(AuditEvent.where(action: "document.version_created", auditable: version)).to be_present
  end

  it "enqueues the file processing job" do
    expect { call }.to have_enqueued_job(DocumentVersions::ProcessFileJob)
  end

  it "leaves no partial version and does not touch current_version when the upload is rejected" do
    call # establish version 1 as the baseline current_version
    original_current_version_id = document.reload.current_version_id

    expect {
      call(file: fixture_upload("malicious.exe", content_type: "application/octet-stream"))
    }.to raise_error(MatterDocs::Errors::UnsupportedFileTypeError)

    expect(document.document_versions.count).to eq(1)
    expect(document.reload.current_version_id).to eq(original_current_version_id)
  end

  it "rejects a new version for a closed matter" do
    matter.update!(status: :closed)

    expect { call }.to raise_error(MatterDocs::Errors::MatterNotOpenError)
  end

  it "allows any editor to create a version when the document is not checked out" do
    other_editor = create(:user)
    create(:membership, user: other_editor, organization: matter.organization)
    create(:matter_membership, matter: matter, user: other_editor, role: :editor)

    expect { call(actor: other_editor) }.not_to raise_error
  end

  it "rejects a version from anyone but the user who checked the document out" do
    checkout_owner = create(:user)
    document.update!(checked_out_by: checkout_owner, checked_out_at: Time.current)

    expect { call(actor: actor) }.to raise_error(MatterDocs::Errors::NotCheckoutOwnerError)
  end

  it "allows the checkout owner to create a version" do
    document.update!(checked_out_by: actor, checked_out_at: Time.current)

    expect { call(actor: actor) }.not_to raise_error
  end

  # This is the concurrency-critical path in the whole app: see the long
  # comment on Documents::CreateVersion for why a pessimistic lock is
  # required. Real threads with their own DB connections and real commits
  # (via the :concurrency tag) are needed to exercise it honestly --
  # transactional fixtures would make every thread share one connection's
  # uncommitted transaction, which can't reproduce a real race.
  describe "concurrent version creation", :concurrency do
    it "never assigns the same version number twice and leaves no partial version" do
      threads_count = 5
      results = Concurrent::Array.new
      errors = Concurrent::Array.new
      barrier = Concurrent::CyclicBarrier.new(threads_count)

      threads = Array.new(threads_count) do |i|
        Thread.new do
          barrier.wait
          ActiveRecord::Base.connection_pool.with_connection do
            version = described_class.call(
              document: document,
              actor: actor,
              file: fixture_upload("sample.pdf", content_type: "application/pdf"),
              notes: "concurrent #{i}"
            )
            results << version.version_number
          rescue StandardError => e
            errors << e
          end
        end
      end
      threads.each(&:join)

      expect(errors).to be_empty
      expect(results.sort).to eq((1..threads_count).to_a)
      expect(document.reload.document_versions.count).to eq(threads_count)
      expect(document.current_version.version_number).to eq(threads_count)
    end
  end
end
