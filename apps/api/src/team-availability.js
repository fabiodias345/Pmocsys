// Operational teams need both members; mandatory NRs must be current.
const TEAM_READY_SQL = `EXISTS (
  SELECT 1 FROM team_compositions composition
  JOIN technicians technician ON technician.id = composition.technician_id
    AND technician.company_id = t.company_id AND technician.active = true
  JOIN assistants assistant ON assistant.id = composition.assistant_id
    AND assistant.company_id = t.company_id AND assistant.active = true
  WHERE composition.team_id = t.id
    AND (NOT t.nr_required OR NOT EXISTS (
      SELECT 1 FROM (VALUES ('NR10'), ('NR35')) required(type)
      WHERE NOT EXISTS (
        SELECT 1 FROM technician_certifications certification
        WHERE certification.technician_id = technician.id
          AND certification.certification_type = required.type
          AND certification.active = true
          AND (certification.expires_on IS NULL OR certification.expires_on >= CURRENT_DATE)
      ) OR NOT EXISTS (
        SELECT 1 FROM assistant_certifications certification
        WHERE certification.assistant_id = assistant.id
          AND certification.certification_type = required.type
          AND certification.active = true
          AND (certification.expires_on IS NULL OR certification.expires_on >= CURRENT_DATE)
      )
    ))
)`;

module.exports = { TEAM_READY_SQL };
