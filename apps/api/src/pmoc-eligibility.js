function hasCompleteEvidence(row = {}) {
  return Boolean(row.has_checklist && row.has_photos && ((row.record_type ?? row.service_type) === 'filter_cleaning' || row.has_signature) && row.has_gps);
}

function isCompletedReportRow(row = {}) {
  if (row.status !== 'completed' || row.execution_completed !== true) return false;
  if (!row.preventive) return hasCompleteEvidence(row);
  const stages = Object.values(row.preventive).filter(Boolean);
  return stages.length > 0 && stages.every(isCompletedReportRow);
}

function completedPmocRecords(records = []) { return records.filter(hasCompleteEvidence); }

module.exports = { hasCompleteEvidence, isCompletedReportRow, completedPmocRecords };
