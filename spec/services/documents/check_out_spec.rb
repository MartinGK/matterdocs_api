require "rails_helper"

RSpec.describe Documents::CheckOut do
  let(:document) { create(:document) }
  let(:actor) { create(:user) }

  it "checks out the document and records an audit event" do
    described_class.call(document: document, actor: actor)

    document.reload
    expect(document.checked_out_by).to eq(actor)
    expect(document.checked_out_at).to be_present
    expect(AuditEvent.where(action: "document.checked_out", auditable: document)).to be_present
  end

  it "rejects checking out an already checked-out document" do
    described_class.call(document: document, actor: actor)
    other_user = create(:user)

    expect {
      described_class.call(document: document, actor: other_user)
    }.to raise_error(MatterDocs::Errors::DocumentCheckedOutError)
  end

  describe "concurrent checkout", :concurrency do
    it "lets exactly one of two simultaneous checkout attempts succeed" do
      contenders = Array.new(2) { create(:user) }
      results = Concurrent::Array.new
      barrier = Concurrent::CyclicBarrier.new(2)

      threads = contenders.map do |user|
        Thread.new do
          barrier.wait
          ActiveRecord::Base.connection_pool.with_connection do
            described_class.call(document: document, actor: user)
            results << :success
          rescue MatterDocs::Errors::DocumentCheckedOutError
            results << :conflict
          end
        end
      end
      threads.each(&:join)

      expect(results.count(:success)).to eq(1)
      expect(results.count(:conflict)).to eq(1)
      expect(contenders).to include(document.reload.checked_out_by)
    end
  end
end
