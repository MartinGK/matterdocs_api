# Governs adding/changing/removing a matter's members. Viewing the member
# list is gated by MatterPolicy#show? on the parent matter instead (see
# MatterMembershipsController) since it's just part of "can see the matter."
class MatterMembershipPolicy < ApplicationPolicy
  def create? = matter_role_at_least?(record.matter, :owner)
  def update? = matter_role_at_least?(record.matter, :owner)
  def destroy? = matter_role_at_least?(record.matter, :owner)
end
