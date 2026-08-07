class CreateDocumentVersions < ActiveRecord::Migration[8.1]
  def change
    create_table :document_versions do |t|
      t.references :document, null: false, foreign_key: true
      t.references :created_by, null: false, foreign_key: { to_table: :users }
      t.integer :version_number, null: false
      t.text :notes
      t.string :checksum, null: false
      t.bigint :file_size, null: false
      t.string :content_type, null: false

      t.timestamps
    end

    add_index :document_versions, %i[document_id version_number], unique: true
  end
end
