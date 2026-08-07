# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_08_06_160452) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "active_storage_attachments", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.string "name", null: false
    t.bigint "record_id", null: false
    t.string "record_type", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.string "content_type"
    t.datetime "created_at", null: false
    t.string "filename", null: false
    t.string "key", null: false
    t.text "metadata"
    t.string "service_name", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "audit_events", force: :cascade do |t|
    t.string "action", null: false
    t.bigint "actor_id"
    t.bigint "auditable_id", null: false
    t.string "auditable_type", null: false
    t.datetime "created_at", null: false
    t.inet "ip_address"
    t.jsonb "metadata", default: {}, null: false
    t.bigint "organization_id", null: false
    t.string "user_agent"
    t.index ["action"], name: "index_audit_events_on_action"
    t.index ["actor_id"], name: "index_audit_events_on_actor_id"
    t.index ["auditable_type", "auditable_id"], name: "index_audit_events_on_auditable_type_and_auditable_id"
    t.index ["organization_id", "created_at"], name: "index_audit_events_on_organization_id_and_created_at"
    t.index ["organization_id"], name: "index_audit_events_on_organization_id"
  end

  create_table "clients", force: :cascade do |t|
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.string "name", null: false
    t.bigint "organization_id", null: false
    t.string "reference_number", null: false
    t.datetime "updated_at", null: false
    t.index ["organization_id", "reference_number"], name: "index_clients_on_organization_id_and_reference_number", unique: true
    t.index ["organization_id"], name: "index_clients_on_organization_id"
  end

  create_table "document_versions", force: :cascade do |t|
    t.string "checksum", null: false
    t.string "content_type", null: false
    t.datetime "created_at", null: false
    t.bigint "created_by_id", null: false
    t.bigint "document_id", null: false
    t.bigint "file_size", null: false
    t.text "notes"
    t.datetime "updated_at", null: false
    t.integer "version_number", null: false
    t.index ["created_by_id"], name: "index_document_versions_on_created_by_id"
    t.index ["document_id", "version_number"], name: "index_document_versions_on_document_id_and_version_number", unique: true
    t.index ["document_id"], name: "index_document_versions_on_document_id"
  end

  create_table "documents", force: :cascade do |t|
    t.datetime "checked_out_at"
    t.bigint "checked_out_by_id"
    t.datetime "created_at", null: false
    t.bigint "created_by_id", null: false
    t.bigint "current_version_id"
    t.datetime "deleted_at"
    t.text "description"
    t.string "document_type", null: false
    t.bigint "matter_id", null: false
    t.string "name", null: false
    t.datetime "updated_at", null: false
    t.index ["checked_out_by_id"], name: "index_documents_on_checked_out_by_id"
    t.index ["created_by_id"], name: "index_documents_on_created_by_id"
    t.index ["current_version_id"], name: "index_documents_on_current_version_id"
    t.index ["deleted_at"], name: "index_documents_on_deleted_at"
    t.index ["matter_id"], name: "index_documents_on_matter_id"
  end

  create_table "matter_memberships", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.bigint "matter_id", null: false
    t.integer "role", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id", null: false
    t.index ["matter_id", "user_id"], name: "index_matter_memberships_on_matter_id_and_user_id", unique: true
    t.index ["matter_id"], name: "index_matter_memberships_on_matter_id"
    t.index ["user_id"], name: "index_matter_memberships_on_user_id"
  end

  create_table "matters", force: :cascade do |t|
    t.bigint "client_id", null: false
    t.datetime "closed_at"
    t.datetime "created_at", null: false
    t.text "description"
    t.string "name", null: false
    t.datetime "opened_at"
    t.bigint "organization_id", null: false
    t.string "reference_number", null: false
    t.integer "status", default: 0, null: false
    t.datetime "updated_at", null: false
    t.index ["client_id"], name: "index_matters_on_client_id"
    t.index ["organization_id", "reference_number"], name: "index_matters_on_organization_id_and_reference_number", unique: true
    t.index ["organization_id"], name: "index_matters_on_organization_id"
    t.index ["status"], name: "index_matters_on_status"
  end

  create_table "memberships", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.bigint "organization_id", null: false
    t.integer "role", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id", null: false
    t.index ["organization_id", "user_id"], name: "index_memberships_on_organization_id_and_user_id", unique: true
    t.index ["organization_id"], name: "index_memberships_on_organization_id"
    t.index ["user_id"], name: "index_memberships_on_user_id"
  end

  create_table "organizations", force: :cascade do |t|
    t.datetime "created_at", null: false
    t.string "name", null: false
    t.string "slug", null: false
    t.datetime "updated_at", null: false
    t.index ["slug"], name: "index_organizations_on_slug", unique: true
  end

  create_table "users", force: :cascade do |t|
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.string "email", null: false
    t.string "first_name", null: false
    t.string "last_name", null: false
    t.string "password_digest", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_users_on_email", unique: true
  end

  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "audit_events", "organizations"
  add_foreign_key "audit_events", "users", column: "actor_id"
  add_foreign_key "clients", "organizations"
  add_foreign_key "document_versions", "documents"
  add_foreign_key "document_versions", "users", column: "created_by_id"
  add_foreign_key "documents", "document_versions", column: "current_version_id"
  add_foreign_key "documents", "matters"
  add_foreign_key "documents", "users", column: "checked_out_by_id"
  add_foreign_key "documents", "users", column: "created_by_id"
  add_foreign_key "matter_memberships", "matters"
  add_foreign_key "matter_memberships", "users"
  add_foreign_key "matters", "clients"
  add_foreign_key "matters", "organizations"
  add_foreign_key "memberships", "organizations"
  add_foreign_key "memberships", "users"
end
