# Plain-Ruby serializers keep response shaping out of controllers without
# pulling in a full serialization gem. Subclasses implement #attributes.
class ApplicationSerializer
  def initialize(record)
    @record = record
  end

  def as_json(*)
    { id: record.id.to_s, type: type, attributes: attributes }
  end

  private

  attr_reader :record

  def type
    record.class.name.underscore
  end

  def attributes
    raise NotImplementedError, "#{self.class} must implement #attributes"
  end
end
