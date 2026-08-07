class CreateMemberships < ActiveRecord::Migration[8.1]
  def change
    create_table :memberships do |t|
      t.references :user, null: false, foreign_key: true
      t.references :organization, null: false, foreign_key: true
      # Integer-backed Rails enum (admin: 0, lawyer: 1, assistant: 2): smaller
      # and faster to index than a string column, and the mapping lives in
      # Ruby so renaming a role doesn't require a migration.
      t.integer :role, null: false

      t.timestamps
    end

    add_index :memberships, %i[organization_id user_id], unique: true
  end
end
