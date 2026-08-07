class CreateClients < ActiveRecord::Migration[8.1]
  def change
    create_table :clients do |t|
      t.references :organization, null: false, foreign_key: true
      t.string :name, null: false
      t.string :reference_number, null: false
      t.boolean :active, null: false, default: true

      t.timestamps
    end

    add_index :clients, %i[organization_id reference_number], unique: true
  end
end
