/** Converte idade aproximada para a única data persistida pelo domínio. */
export function approximateBirthdateFromAge(ageYears: number, now = new Date()): string {
  if (!Number.isInteger(ageYears) || ageYears < 0 || ageYears > 50) {
    throw new Error('invalid approximate age');
  }
  const date = new Date(
    Date.UTC(now.getUTCFullYear() - ageYears, now.getUTCMonth(), now.getUTCDate())
  );
  return date.toISOString().slice(0, 10);
}

export function approximateAgeFromBirthdate(birthdate: string, now = new Date()): number {
  const born = new Date(`${birthdate}T00:00:00.000Z`);
  let age = now.getUTCFullYear() - born.getUTCFullYear();
  const birthdayPassed =
    now.getUTCMonth() > born.getUTCMonth() ||
    (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() >= born.getUTCDate());
  if (!birthdayPassed) age -= 1;
  return Math.max(0, age);
}
