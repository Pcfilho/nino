import type { PublicPetHealthSummary } from '@nino/shared';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

function summaryLines(summary: PublicPetHealthSummary): string[] {
  const lines = [
    `Pet: ${summary.pet.name}`,
    `Especie: ${summary.pet.species === 'dog' ? 'Cachorro' : 'Gato'}`,
    `Raca: ${summary.pet.breed ?? 'Nao informada'}`,
    `Nascimento: ${summary.pet.birthdate ?? 'Nao informado'}`,
    '',
    'Vacinas',
    ...summary.immunizations.map(
      (item) =>
        `- ${item.name}: ${item.administeredAt}${item.nextDueAt ? ` | proxima ${item.nextDueAt}` : ''}`
    ),
    '',
    'Medicacoes ativas',
    ...summary.medications.map(
      (item) => `- ${item.name}, ${item.dosage}, ${item.times.join(', ')}`
    ),
    '',
    'Peso',
    ...summary.weights.map((item) => `- ${item.measuredAt}: ${item.weightKg} kg`),
    '',
    'Dieta ativa',
    ...summary.diets.map(
      (item) =>
        `- ${item.foodName}: ${item.portionAmount} ${item.portionUnit}, ${item.mealsPerDay}x/dia`
    ),
  ];
  return lines.map((line) => line || ' ').map((line) => line.replace(/[^\x20-\x7EÀ-ÿ]/g, '?'));
}

export function renderPetCardHtml(summary: PublicPetHealthSummary): string {
  const list = (items: string[]) =>
    items.length
      ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
      : '<p>Nenhum registro.</p>';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Carteira de ${escapeHtml(summary.pet.name)}</title><style>body{font:16px system-ui;color:#302822;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.5}h1,h2{color:#754a35}section{border-top:1px solid #dccfc6;padding-top:12px;margin-top:24px}.meta{color:#756b65;font-size:14px}</style></head><body><h1>Carteira de saúde — ${escapeHtml(summary.pet.name)}</h1><p>${escapeHtml(summary.pet.species === 'dog' ? 'Cachorro' : 'Gato')} · ${escapeHtml(summary.pet.breed ?? 'Raça não informada')}</p><section><h2>Vacinas</h2>${list(summary.immunizations.map((item) => `${item.name} — aplicada em ${item.administeredAt}${item.nextDueAt ? `, próxima em ${item.nextDueAt}` : ''}`))}</section><section><h2>Medicações ativas</h2>${list(summary.medications.map((item) => `${item.name} — ${item.dosage} (${item.times.join(', ')})`))}</section><section><h2>Peso</h2>${list(summary.weights.map((item) => `${item.measuredAt} — ${item.weightKg} kg`))}</section><section><h2>Dieta ativa</h2>${list(summary.diets.map((item) => `${item.foodName} — ${item.portionAmount} ${item.portionUnit}, ${item.mealsPerDay}x ao dia`))}</section><p class="meta">Resumo vivo, atualizado em ${escapeHtml(new Date(summary.generatedAt).toLocaleString('pt-BR'))}.</p></body></html>`;
}

export async function renderPetCardPdf(summary: PublicPetHealthSummary): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  let page = document.addPage([595, 842]);
  let y = 794;
  for (const [index, line] of summaryLines(summary).entries()) {
    if (y < 50) {
      page = document.addPage([595, 842]);
      y = 794;
    }
    const isHeading =
      index === 0 || ['Vacinas', 'Medicacoes ativas', 'Peso', 'Dieta ativa'].includes(line);
    page.drawText(line.slice(0, 92), {
      x: 48,
      y,
      size: isHeading ? 15 : 10.5,
      font: isHeading ? bold : font,
      color: rgb(0.19, 0.16, 0.13),
    });
    y -= isHeading ? 24 : 17;
  }
  return document.save();
}
