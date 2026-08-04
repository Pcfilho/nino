export function isBirthdayOn(birthdate: string | null, date = new Date()): boolean {
  if (!birthdate) return false;
  const [, month, day] = birthdate.split('-').map(Number);
  return date.getMonth() + 1 === month && date.getDate() === day;
}
