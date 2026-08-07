require "rails_helper"

RSpec.describe DocumentPolicy do
  let(:organization) { create(:organization) }
  let(:matter) { create(:matter, client: create(:client, organization: organization)) }
  let(:document) { create(:document, matter: matter) }

  def set_current(user, org_role:)
    Current.organization = organization
    Current.membership = create(:membership, user: user, organization: organization, role: org_role)
  end

  it "permits viewers to see the document but not create or update" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :viewer)

    policy = described_class.new(user, document)
    expect(policy).to permit_action(:show)
    expect(policy).to forbid_actions(%i[create update])
  end

  it "permits editors to create and update documents" do
    user = create(:user)
    set_current(user, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: user, role: :editor)

    policy = described_class.new(user, document)
    expect(policy).to permit_actions(%i[show create update])
  end

  it "permits organization admins regardless of matter membership" do
    user = create(:user)
    set_current(user, org_role: :admin)

    policy = described_class.new(user, document)
    expect(policy).to permit_actions(%i[show create update])
  end

  it "forbids non-members" do
    user = create(:user)
    set_current(user, org_role: :lawyer)

    policy = described_class.new(user, document)
    expect(policy).to forbid_action(:show)
  end

  it "restricts check_out/check_in to editors and owners" do
    viewer = create(:user)
    set_current(viewer, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: viewer, role: :viewer)
    viewer_policy = described_class.new(viewer, document)
    expect(viewer_policy).to forbid_actions(%i[check_out check_in])

    editor = create(:user)
    Current.membership = create(:membership, user: editor, organization: organization, role: :lawyer)
    create(:matter_membership, matter: matter, user: editor, role: :editor)
    editor_policy = described_class.new(editor, document)
    expect(editor_policy).to permit_actions(%i[check_out check_in])
  end

  it "restricts destroy/restore to matter owners and org admins" do
    editor = create(:user)
    set_current(editor, org_role: :lawyer)
    create(:matter_membership, matter: matter, user: editor, role: :editor)
    editor_policy = described_class.new(editor, document)
    expect(editor_policy).to forbid_actions(%i[destroy restore])

    owner = create(:user)
    Current.membership = create(:membership, user: owner, organization: organization, role: :lawyer)
    create(:matter_membership, matter: matter, user: owner, role: :owner)
    owner_policy = described_class.new(owner, document)
    expect(owner_policy).to permit_actions(%i[destroy restore])
  end

  describe "Scope" do
    it "narrows by matter accessibility, leaving deleted-state filtering to the caller" do
      accessible_matter = matter
      deleted = create(:document, matter: accessible_matter, deleted_at: Time.current)
      visible = create(:document, matter: accessible_matter)
      other_matter = create(:matter, client: create(:client, organization: organization))
      create(:document, matter: other_matter)

      user = create(:user)
      set_current(user, org_role: :lawyer)
      create(:matter_membership, matter: accessible_matter, user: user, role: :viewer)

      resolved = described_class::Scope.new(user, Document.kept).resolve

      expect(resolved).to contain_exactly(visible)
      expect(resolved).not_to include(deleted)
    end
  end
end
