class CreateMatterMemberships < ActiveRecord::Migration[8.1]
  def change
    create_table :matter_memberships do |t|
      t.references :matter, null: false, foreign_key: true
      t.references :user, null: false, foreign_key: true
      # Integer-backed enum (viewer: 0, editor: 1, owner: 2), same rationale
      # as Membership#role.
      t.integer :role, null: false

      t.timestamps
    end

    add_index :matter_memberships, %i[matter_id user_id], unique: true
  end
end
