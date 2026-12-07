/**
 * Computes the calendar date (YYYY-MM-DD) in the business's IANA timezone
 * and returns it as a UTC-midnight Date matching PostgreSQL @db.Date.
 * @param {string} timezone
 * @param {Date} [referenceDate]
 * @returns {{ dateString: string, dateValue: Date }}
 */
export function getBusinessDate(timezone = 'UTC', referenceDate = new Date()) {
  let dateString;
  try {
    dateString = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(referenceDate);
  } catch {
    dateString = referenceDate.toISOString().slice(0, 10);
  }

  return {
    dateString,
    dateValue: new Date(`${dateString}T00:00:00.000Z`),
  };
}
