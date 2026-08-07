class CreateDocuments < ActiveRecord::Migration[8.1]
  def change
    create_table :documents do |t|
      t.references :matter, null: false, foreign_key: true
      t.references :created_by, null: false, foreign_key: { to_table: :users }
      t.string :name, null: false
      t.text :description
      t.string :document_type, null: false
      # current_version_id is added in a later migration once
      # document_versions exists (documents <-> document_versions is a
      # circular reference: a version belongs to a document, but a
      # document also points at its current version).
      t.references :checked_out_by, foreign_key: { to_table: :users }
      t.datetime :checked_out_at
      t.datetime :deleted_at

      t.timestamps
    end

    add_index :documents, :deleted_at
  end
end
