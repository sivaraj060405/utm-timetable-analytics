/** UTC timestamp in the 'YYYY-MM-DD HH:MM:SS' form stored in TIMESTAMP columns. */
export function toSqlDateTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** Reads a TIMESTAMP value back as UTC ('YYYY-MM-DD HH:MM:SS', with or without 'T' or fractions). */
export function fromSqlDateTime(value: string | Date): Date {
  if (value instanceof Date) return value;
  const iso = value.trim().replace(" ", "T");
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`);
}
