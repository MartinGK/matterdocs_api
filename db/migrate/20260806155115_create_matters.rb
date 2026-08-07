class CreateMatters < ActiveRecord::Migration[8.1]
  def change
    create_table :matters do |t|
      t.references :client, null: false, foreign_key: true
      # Denormalized from client.organization_id. Matters, and later
      # documents, are queried and authorized by organization constantly
      # (every request scopes to Current.organization); storing the tenant
      # id directly avoids a join through clients on every query and lets
      # Postgres enforce "reference number unique within the organization"
      # with a plain composite index instead of a cross-table constraint.
      t.references :organization, null: false, foreign_key: true
      t.string :name, null: false
      t.string :reference_number, null: false
      t.text :description
      t.integer :status, null: false, default: 0
      t.datetime :opened_at
      t.datetime :closed_at

      t.timestamps
    end

    add_index :matters, %i[organization_id reference_number], unique: true
    add_index :matters, :status
  end
end
