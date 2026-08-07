require "rails_helper"

RSpec.describe Documents::CheckIn do
  let(:organization) { create(:organization) }
  let(:matter) { create(:matter, client: create(:client, organization: organization)) }
  let(:document) { create(:document, matter: matter) }
  let(:checkout_owner) { create(:user) }

  before do
    create(:membership, user: checkout_owner, organization: organization)
    document.update!(checked_out_by: checkout_owner, checked_out_at: Time.current)
  end

  it "releases the checkout when called by the checkout owner" do
    described_class.call(document: document, actor: checkout_owner)

    document.reload
    expect(document.checked_out_by).to be_nil
    expect(document.checked_out_at).to be_nil
    expect(AuditEvent.where(action: "document.checked_in", auditable: document)).to be_present
  end

  it "lets a matter owner force-release someone else's checkout" do
    matter_owner = create(:user)
    create(:matter_membership, matter: matter, user: matter_owner, role: :owner)

    described_class.call(document: document, actor: matter_owner)

    expect(document.reload.checked_out_by).to be_nil
  end

  it "lets an organization admin force-release someone else's checkout" do
    org_admin = create(:user)
    create(:membership, user: org_admin, organization: organization, role: :admin)

    described_class.call(document: document, actor: org_admin)

    expect(document.reload.checked_out_by).to be_nil
  end

  it "rejects release from a user who is neither the checkout owner nor a matter owner" do
    other_editor = create(:user)
    create(:matter_membership, matter: matter, user: other_editor, role: :editor)

    expect {
      described_class.call(document: document, actor: other_editor)
    }.to raise_error(MatterDocs::Errors::NotCheckoutOwnerError)
    expect(document.reload.checked_out_by).to eq(checkout_owner)
  end

  it "rejects releasing a document that isn't checked out" do
    document.update!(checked_out_by: nil, checked_out_at: nil)

    expect {
      described_class.call(document: document, actor: checkout_owner)
    }.to raise_error(MatterDocs::Errors::DocumentNotCheckedOutError)
  end
end
