# Idempotent development seed data. Re-running `bin/rails db:seed` is safe.
#
# Credentials (development only -- see README "Setup" for the full list):
#   admin@harborview.example      / password123  (organization admin)
#   lawyer1@harborview.example    / password123  (lawyer)
#   lawyer2@harborview.example    / password123  (lawyer)
#   assistant@harborview.example  / password123  (assistant)

require "tempfile"

def seed_upload(filename, content, content_type)
  tempfile = Tempfile.new(filename, encoding: "ascii-8bit")
  tempfile.write(content)
  tempfile.rewind
  ActionDispatch::Http::UploadedFile.new(tempfile: tempfile, filename: filename, type: content_type)
end

ActiveRecord::Base.transaction do
  organization = Organization.find_or_create_by!(slug: "harborview-legal") do |org|
    org.name = "Harborview Legal Partners"
  end

  admin = User.find_or_create_by!(email: "admin@harborview.example") do |u|
    u.first_name = "Alice"
    u.last_name = "Harborview"
    u.password = "password123"
  end
  Membership.find_or_create_by!(user: admin, organization: organization) { |m| m.role = :admin }

  lawyer1 = User.find_or_create_by!(email: "lawyer1@harborview.example") do |u|
    u.first_name = "Liam"
    u.last_name = "Cole"
    u.password = "password123"
  end
  Membership.find_or_create_by!(user: lawyer1, organization: organization) { |m| m.role = :lawyer }

  lawyer2 = User.find_or_create_by!(email: "lawyer2@harborview.example") do |u|
    u.first_name = "Nora"
    u.last_name = "Bishop"
    u.password = "password123"
  end
  Membership.find_or_create_by!(user: lawyer2, organization: organization) { |m| m.role = :lawyer }

  assistant = User.find_or_create_by!(email: "assistant@harborview.example") do |u|
    u.first_name = "Priya"
    u.last_name = "Shah"
    u.password = "password123"
  end
  Membership.find_or_create_by!(user: assistant, organization: organization) { |m| m.role = :assistant }

  client_a = Client.find_or_create_by!(organization: organization, reference_number: "CL-0001") do |c|
    c.name = "Northbridge Manufacturing"
    c.active = true
  end
  client_b = Client.find_or_create_by!(organization: organization, reference_number: "CL-0002") do |c|
    c.name = "Solace Health Systems"
    c.active = true
  end

  [ client_a, client_b ].each do |client|
    next if AuditEvent.exists?(action: "client.created", auditable: client)

    AuditEvents::Record.call(organization: organization, actor: admin, action: "client.created", auditable: client)
  end

  matter1 = Matter.find_or_create_by!(organization: organization, reference_number: "M-0001") do |m|
    m.client = client_a
    m.name = "Northbridge / Acme Asset Acquisition"
    m.description = "Acquisition of manufacturing assets from Acme Co."
    m.status = :open
    m.opened_at = 3.months.ago
  end
  MatterMembership.find_or_create_by!(matter: matter1, user: lawyer1) { |mm| mm.role = :owner }
  MatterMembership.find_or_create_by!(matter: matter1, user: lawyer2) { |mm| mm.role = :editor }
  MatterMembership.find_or_create_by!(matter: matter1, user: assistant) { |mm| mm.role = :viewer }

  matter2 = Matter.find_or_create_by!(organization: organization, reference_number: "M-0002") do |m|
    m.client = client_a
    m.name = "Northbridge Regulatory Consultation"
    m.description = "Ongoing environmental compliance consultation."
    m.status = :open
    m.opened_at = 1.month.ago
  end
  MatterMembership.find_or_create_by!(matter: matter2, user: lawyer2) { |mm| mm.role = :owner }
  MatterMembership.find_or_create_by!(matter: matter2, user: assistant) { |mm| mm.role = :editor }

  matter3 = Matter.find_or_create_by!(organization: organization, reference_number: "M-0003") do |m|
    m.client = client_b
    m.name = "Solace v. Meridian Insurance Dispute"
    m.description = "Contract dispute litigation, now resolved."
    m.status = :closed
    m.opened_at = 8.months.ago
    m.closed_at = 1.week.ago
  end
  MatterMembership.find_or_create_by!(matter: matter3, user: lawyer1) { |mm| mm.role = :owner }
  MatterMembership.find_or_create_by!(matter: matter3, user: assistant) { |mm| mm.role = :editor }

  [ matter1, matter2, matter3 ].each do |matter|
    next if AuditEvent.exists?(action: "matter.created", auditable: matter)

    AuditEvents::Record.call(organization: organization, actor: admin, action: "matter.created", auditable: matter)
  end

  # Documents/versions only go on open matters -- Documents::Create enforces
  # the same "matter must be open" rule the API does.
  if matter1.documents.none?
    apa = Documents::Create.call(
      matter: matter1, actor: lawyer1, name: "Asset Purchase Agreement",
      description: "Primary agreement governing the acquisition.", document_type: "contract",
      file: seed_upload("apa_v1.txt", "ASSET PURCHASE AGREEMENT\n\nDraft 1 between Northbridge and Acme Co.", "text/plain"),
      version_notes: "Initial draft"
    )
    Documents::CreateVersion.call(
      document: apa, actor: lawyer2,
      file: seed_upload("apa_v2.txt", "ASSET PURCHASE AGREEMENT\n\nDraft 2, incorporating counterparty redlines.", "text/plain"),
      notes: "Incorporated counterparty redlines"
    )

    Documents::Create.call(
      matter: matter1, actor: lawyer2, name: "Due Diligence Checklist",
      description: "Tracking open diligence items.", document_type: "memo",
      file: seed_upload("dd_checklist.txt", "DUE DILIGENCE CHECKLIST\n- Title search\n- Environmental report\n- UCC lien search", "text/plain"),
      version_notes: "Initial checklist"
    )
  end

  if matter2.documents.none?
    Documents::Create.call(
      matter: matter2, actor: lawyer2, name: "Regulatory Filing Draft",
      description: "Draft submission to the environmental board.", document_type: "filing",
      file: seed_upload("filing_draft.txt", "DRAFT REGULATORY FILING\n\nSubmitted on behalf of Northbridge Manufacturing.", "text/plain"),
      version_notes: "First pass"
    )
  end
end

puts "Seed complete."
puts "Organization: Harborview Legal Partners (harborview-legal)"
puts ""
puts "Development login credentials (see README for the full list):"
puts "  admin@harborview.example      / password123  (admin)"
puts "  lawyer1@harborview.example    / password123  (lawyer)"
puts "  lawyer2@harborview.example    / password123  (lawyer)"
puts "  assistant@harborview.example  / password123  (assistant)"
