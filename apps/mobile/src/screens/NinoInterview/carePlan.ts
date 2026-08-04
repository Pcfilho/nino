import type { PetSizeCategory, Species } from '@nino/shared';

/**
 * A lei da entrevista (spec-06 §10.2): **toda pergunta que o Nino faz tem que se manifestar
 * visivelmente no que ele devolve.** Este arquivo é onde essa lei é cumprida — cada resposta
 * coletada entra em pelo menos um item do plano abaixo. Pergunta nova sem linha nova aqui é
 * coleta disfarçada de entrevista, e não entra.
 *
 * Mapa (pergunta → onde aparece):
 *   espécie (confirmada da vision, ou perguntada) → item `watch` + escala de peso das opções
 *   idade                                         → item `watch` (fase da curva de peso)
 *   peso                                          → item `weight` (faixa ecoada + porte guardado)
 *   vacinas em dia?                               → item `vaccine` (status + porta pra carteira)
 *   raça/cor confirmadas                          → cabeçalho do plano (eco do que ele acertou)
 *
 * Degradação (ADR 0007, anti-punição): pergunta pulada NÃO vira pendência acusatória. O item
 * continua na tela com `known: false` e copy de convite ("quando quiser me contar"), nunca de
 * cobrança. O plano sempre tem os três itens — pular tudo devolve um plano coerente, não um
 * buraco.
 *
 * SEGUNDA LEI, a que a revisão adversarial cobrou (§10.2 de novo, agora do lado do Nino): o
 * plano só pode PROMETER o que o app sabe fazer hoje. Foi por isso que o calendário de vacina
 * derivado da idade morreu aqui: `ninoInterview.plan.vaccine.schedule.*` afirmava um ritmo de
 * lembrete ("ficam mais juntinhos", "espaço ao longo do ano") que nada no código produz —
 * lembrete de imunização só nasce do `nextDueAt` de uma linha JÁ CADASTRADA na carteira
 * (`useImmunizations.ts`), e a entrevista de propósito não cria linha nenhuma
 * (`useInterviewPersistence.ts`). Cadência de vacina a partir de idade é fala clínica, e fala
 * clínica é do Dr. Pet. O que sobrou é o que é verdade: o Nino guarda a resposta e ABRE A
 * CARTEIRA — afordância real, verificada pelo teste `carePlanCopy.test.ts`.
 */

export const AGE_BANDS = ['puppy', 'young', 'adult', 'senior'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const WEIGHT_BANDS = ['xs', 'sm', 'md', 'lg'] as const;
export type WeightBand = (typeof WEIGHT_BANDS)[number];

export const VACCINE_STATUSES = ['upToDate', 'unsure', 'behind'] as const;
export type VaccineStatus = (typeof VACCINE_STATUSES)[number];

/** Traços que a vision viu e o tutor confirmou por toque (os descartados não entram). */
export interface ConfirmedTraits {
  breed: string | null;
  color: string | null;
  coat: string | null;
}

export interface InterviewAnswers {
  species: Species | null;
  traits: ConfirmedTraits;
  ageBand: AgeBand | null;
  weightBand: WeightBand | null;
  /**
   * Peso DIGITADO em kg, quando o tutor preferiu o número à faixa (pedido do Paulo: "por conta
   * das medicações"). Mutuamente exclusivo com `weightBand` — a UI só alimenta um dos dois por
   * vez. Ao contrário da faixa, isto é medição de verdade e vira entrada na curva de peso, não
   * só porte (ver `useInterviewPersistence.ts`).
   */
  weightKg: number | null;
  vaccineStatus: VaccineStatus | null;
  /**
   * #341: só existe quando o tutor PULOU o nome no reveal e a entrevista perguntou de novo. Não
   * entra em `buildCarePlan` nem em `answeredCount` de propósito: o nome não é uma resposta de
   * cuidado, é a identificação que o plano inteiro usa pra falar. Fora desse caso vem `null`,
   * porque o nome já está no perfil desde o seed.
   */
  name: string | null;
}

export const EMPTY_TRAITS: ConfirmedTraits = { breed: null, color: null, coat: null };

export const EMPTY_ANSWERS: InterviewAnswers = {
  species: null,
  traits: EMPTY_TRAITS,
  ageBand: null,
  weightBand: null,
  weightKg: null,
  vaccineStatus: null,
  name: null,
};

export type CarePlanItemId = 'vaccine' | 'weight' | 'watch';

export interface CarePlanItem {
  id: CarePlanItemId;
  /** false = a pergunta que alimenta este item foi pulada; a copy vira convite, não cobrança. */
  known: boolean;
  titleKey: string;
  /** Uma frase por chave; o render junta com espaço. */
  bodyKeys: string[];
  /**
   * Rótulo da afordância REAL do item — a tela pra onde ele leva. Item sem `actionKey` é só
   * leitura. É isto que faz a resposta ter consequência visível em vez de virar promessa.
   */
  actionKey?: string;
}

const PREFIX = 'ninoInterview.plan';

export type WeightScale = 'dog' | 'cat' | 'unknown';

/**
 * A escala de peso muda com a espécie — e sem espécie ela é NEUTRA, não a de cão.
 *
 * O caminho degradado (sem identidade da vision) é o único vivo hoje, e nele a espécie some
 * inteira se o tutor pular a pergunta. Cair na escala de cão fazia todo dono de gato ver
 * "Até 10 kg / De 10 a 25 kg" e sair com `sizeCategory: 'small'` carimbado. A escala `unknown`
 * é em kg puro, que é neutro por definição, e cobre as duas espécies sem mentir para nenhuma.
 */
export function weightScaleFor(species: Species | null): WeightScale {
  if (species === 'cat') return 'cat';
  if (species === 'dog') return 'dog';
  return 'unknown';
}

/** Chave i18n do rótulo de uma faixa de peso (mesma chave na pergunta e no plano). */
export function weightBandLabelKey(species: Species | null, band: WeightBand): string {
  return `ninoInterview.weight.options.${weightScaleFor(species)}.${band}`;
}

/** Porte persistido no perfil a partir da faixa escolhida (o único dado de peso que é fato). */
export function sizeCategoryFor(species: Species | null, band: WeightBand): PetSizeCategory {
  if (weightScaleFor(species) === 'cat') {
    return band === 'lg' ? 'large' : band === 'md' ? 'medium' : 'small';
  }
  // Cão e escala neutra compartilham o corte: em ambas o `xs` é o porte pequeno, o `sm` o médio
  // e o resto grande. A escala neutra (até 5 / 5-15 / 15-30 / +30 kg) é em kg puro, então o
  // porte sai do próprio peso — não de um palpite de espécie que ninguém deu.
  return band === 'xs' ? 'small' : band === 'sm' ? 'medium' : 'large';
}

/**
 * Interpreta o texto digitado no passo de peso (#peso-digitado). Aceita vírgula OU ponto — no
 * Brasil o tutor digita "8,5" — e devolve `null` para qualquer coisa que não seja um peso
 * plausível: o teclado numérico não impede um campo vazio, um "0" ou um "999" de chegar aqui.
 * As mesmas regras do contrato (`weight.ts`): positivo, até 200 kg, arredondado a 2 casas (o
 * `multipleOf(0.01)` do schema rejeitaria sujeira de ponto flutuante como 8.500000000000001).
 *
 * `String.replace` (sem `/g/`) troca só a PRIMEIRA vírgula: "8,5,3" ou "8.5,2" viram lixo pro
 * `Number()` e voltam `null` em vez de um valor inventado a partir de um separador de milhar.
 */
export function parseWeightKgInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0 || value > 200) return null;
  return Math.round(value * 100) / 100;
}

/**
 * O inverso de `parseWeightKgInput`, e existe pelo mesmo motivo que ele: quem digita "8,5" tem que
 * ler "8,5" de volta. Mostrar "8.5" no plano é o mesmo número escrito errado, na tela que o tutor
 * lê logo depois de digitar.
 *
 * Sem `Intl`: ele não é usado em lugar nenhum deste app, e o suporte do Hermes varia com o build —
 * estrear a dependência num número de duas casas seria pagar risco por nada. Os dois idiomas do
 * app cabem numa troca de separador.
 */
export function formatWeightKg(weightKg: number, language: string): string {
  const texto = String(weightKg);
  return language.startsWith('pt') ? texto.replace('.', ',') : texto;
}

/** Os mesmos 2 cortes por espécie que dividem as faixas em `ninoInterview.weight.options.*`. */
const WEIGHT_KG_CUTOFFS: Record<WeightScale, { small: number; medium: number }> = {
  dog: { small: 10, medium: 25 },
  cat: { small: 5, medium: 7 },
  unknown: { small: 5, medium: 15 },
};

/**
 * Porte a partir do peso EXATO digitado — a irmã de `sizeCategoryFor` pra quem não tocou faixa
 * nenhuma. Os cortes são os MESMOS números que já aparecem na copy da pergunta (10/25 kg pro
 * cão, 5/7 pro gato, 5/15 na escala neutra): quem digita "24" tem que cair no mesmo porte de
 * quem teria tocado "De 10 a 25 kg". Duplicados de propósito — mudar um sem o outro quebra essa
 * paridade, e é isso que `carePlan.test.ts` mede.
 */
export function sizeCategoryForWeightKg(
  species: Species | null,
  weightKg: number
): PetSizeCategory {
  const { small, medium } = WEIGHT_KG_CUTOFFS[weightScaleFor(species)];
  if (weightKg <= small) return 'small';
  if (weightKg <= medium) return 'medium';
  return 'large';
}

/** Meses estimados no meio de cada faixa etária — vira `birthdate` com `isEstimated: true`. */
const AGE_BAND_MONTHS: Record<AgeBand, number> = {
  puppy: 6,
  young: 24,
  adult: 60,
  senior: 108,
};

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Data de nascimento ESTIMADA (nunca apresentada como exata) a partir da faixa etária.
 *
 * Montada a partir dos componentes LOCAIS, nunca de `toISOString()`: no Brasil (UTC-3) uma
 * entrevista às 23h30 viraria o dia se a data fosse lida em UTC. E o dia é grampeado no último
 * dia do mês de destino, senão `setMonth` transborda (31/08 menos 6 meses viraria 03/03).
 */
export function estimatedBirthdate(band: AgeBand, today: Date = new Date()): string {
  const target = new Date(today.getFullYear(), today.getMonth() - AGE_BAND_MONTHS[band], 1);
  const lastDayOfTargetMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const day = Math.min(today.getDate(), lastDayOfTargetMonth);
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(day)}`;
}

/**
 * O item de vacina. A idade NÃO entra aqui (ver a segunda lei no topo do arquivo): calendário
 * de vacina derivado de faixa etária é fala clínica que o app não executa.
 *
 * A afordância existe SEMPRE, respondida ou pulada — é ela que dá consequência à pergunta. A
 * carteira de vacinação (`/vaccinations`) já existe; abrir a carteira é algo que o Nino faz de
 * verdade, ao contrário do lembrete que ele prometia antes.
 */
function vaccineItem(answers: InterviewAnswers): CarePlanItem {
  const base = {
    id: 'vaccine' as const,
    titleKey: `${PREFIX}.vaccine.title`,
    actionKey: `${PREFIX}.vaccine.action`,
  };
  if (!answers.vaccineStatus) {
    return { ...base, known: false, bodyKeys: [`${PREFIX}.vaccine.unknown`] };
  }
  return { ...base, known: true, bodyKeys: [`${PREFIX}.vaccine.status.${answers.vaccineStatus}`] };
}

function weightItem(answers: InterviewAnswers): CarePlanItem {
  const base = { id: 'weight' as const, titleKey: `${PREFIX}.weight.title` };
  // Peso digitado é medição de verdade (vira entrada na curva), então tem copy própria — a
  // linha de faixa ("De 10 a 25 kg") não faz sentido pra quem respondeu "12,3".
  if (answers.weightKg !== null) {
    return { ...base, known: true, bodyKeys: [`${PREFIX}.weight.exact`, `${PREFIX}.weight.exactDose`] };
  }
  if (!answers.weightBand) {
    return { ...base, known: false, bodyKeys: [`${PREFIX}.weight.unknown`] };
  }
  return { ...base, known: true, bodyKeys: [`${PREFIX}.weight.band`, `${PREFIX}.weight.dose`] };
}

function watchItem(answers: InterviewAnswers): CarePlanItem {
  const bodyKeys: string[] = [];
  if (answers.ageBand) {
    // `young` e `adult` compartilham a mesma linha: a curva de peso se comporta igual nas duas.
    const stage =
      answers.ageBand === 'puppy' ? 'puppy' : answers.ageBand === 'senior' ? 'senior' : 'steady';
    bodyKeys.push(`${PREFIX}.watch.age.${stage}`);
  }
  if (answers.species) bodyKeys.push(`${PREFIX}.watch.species.${answers.species}`);
  if (bodyKeys.length === 0) {
    return {
      id: 'watch',
      known: false,
      titleKey: `${PREFIX}.watch.title`,
      bodyKeys: [`${PREFIX}.watch.unknown`],
    };
  }
  return { id: 'watch', known: true, titleKey: `${PREFIX}.watch.title`, bodyKeys };
}

/** O plano de cuidado: sempre três itens, cada um construído só com o que foi respondido. */
export function buildCarePlan(answers: InterviewAnswers): CarePlanItem[] {
  return [vaccineItem(answers), weightItem(answers), watchItem(answers)];
}

/**
 * Quantas perguntas o TUTOR efetivamente respondeu (métrica de funil, não de cobrança).
 *
 * `species` só conta quando ele respondeu de fato (caminho degradado, em que o Nino pergunta):
 * no caminho normal ela vem preenchida pela vision, e contá-la inflaria a métrica de quem
 * pulou tudo.
 */
export function answeredCount(answers: InterviewAnswers, speciesAnswered = false): number {
  // Peso conta UMA vez, seja qual caminho respondeu (faixa OU número) — os dois são mutuamente
  // exclusivos, nunca os dois juntos.
  const weightAnswered = answers.weightBand !== null || answers.weightKg !== null;
  const questions = [answers.ageBand !== null, weightAnswered, answers.vaccineStatus !== null];
  return questions.filter(Boolean).length + (speciesAnswered ? 1 : 0);
}
