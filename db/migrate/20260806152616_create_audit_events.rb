class CreateAuditEvents < ActiveRecord::Migration[8.1]
  def change
    # Append-only log: no updated_at column, and the model forbids update/destroy.
    create_table :audit_events do |t|
      t.references :organization, null: false, foreign_key: true
      t.references :actor, null: true, foreign_key: { to_table: :users }
      t.string :action, null: false
      t.string :auditable_type, null: false
      t.bigint :auditable_id, null: false
      t.jsonb :metadata, null: false, default: {}
      t.inet :ip_address
      t.string :user_agent
      t.datetime :created_at, null: false
    end

    add_index :audit_events, %i[organization_id created_at]
    add_index :audit_events, %i[auditable_type auditable_id]
    add_index :audit_events, :action
  end
end
