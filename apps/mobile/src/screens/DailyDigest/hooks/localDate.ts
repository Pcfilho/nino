/**
 * A data do digest é o DIA DO TUTOR, não o dia UTC: `toISOString().slice(0,10)` viraria o dia
 * cedo demais (ou tarde demais) para quem está a oeste/leste de Greenwich, e o resumo do dia
 * mudaria de conteúdo no meio da noite do tutor.
 */
export function localDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

/** Meia-noite LOCAL de uma data `YYYY-MM-DD` — sem passar por `new Date(string)`, que interpreta
 *  data pura como UTC e desloca o dia em fuso negativo. */
export function startOfLocalDay(date: string): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

/** Diferença em dias de CALENDÁRIO (não em 24h): "amanhã" continua sendo 1 mesmo na virada do
 *  horário de verão, que tem dias de 23 e 25 horas. */
export function calendarDaysBetween(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86_400_000);
}
