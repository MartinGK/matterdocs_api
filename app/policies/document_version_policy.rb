# Checkout ownership (whether *this* user may create the *next* version
# right now) is enforced inside Documents::CreateVersion's locked
# transaction, not here -- checking it here would race against a
# concurrent checkout between this policy check and the write.
class DocumentVersionPolicy < ApplicationPolicy
  def show? = matter_accessible?(matter)
  def create? = matter_role_at_least?(matter, :editor)

  private

  def matter
    record.document.matter
  end
end
