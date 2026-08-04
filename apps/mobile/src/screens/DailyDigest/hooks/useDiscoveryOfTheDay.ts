import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';

/**
 * Quantas curiosidades existem POR ESPÉCIE em `resources.ts`
 * (`dailyDigest.discovery.dog.*` / `.cat.*`). O número mora aqui porque a rotação precisa dele,
 * e `spec-11-hoje-all-done.md` §9 já declara que o lote completo (~30/espécie) é tarefa de
 * conteúdo de uma issue própria. Cerca contra dessincronizar: `useDiscoveryOfTheDay.test.ts`
 * conta as chaves reais nos dois idiomas.
 */
export const DISCOVERY_COUNT = 8;

/**
 * Rotação determinística por dia do ano (spec-11 §6) — a mesma curiosidade o dia inteiro, uma
 * nova amanhã, sem estado persistido e sem aleatoriedade (que faria o card trocar de texto a
 * cada re-render).
 */
export function discoveryIndexFor(now: Date, count = DISCOVERY_COUNT): number {
  const startOfYear = Date.UTC(now.getFullYear(), 0, 1);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today - startOfYear) / 86_400_000) % count;
}

/**
 * ZERO IA, zero backend, zero custo por visualização (spec-11 §9): o texto sai do bundle i18n
 * local. Nenhum fetch, nenhuma query, nada de `apps/api` no caminho de render — em modo avião o
 * card renderiza idêntico. Qualquer proposta de "melhorar com IA" é mudança de escopo com spec
 * nova, não evolução silenciosa deste hook.
 */
export function useDiscoveryOfTheDay(
  species: Species | null | undefined,
  petName: string | null | undefined,
  now = new Date()
): string | null {
  const { t } = useTranslation();
  // Sem espécie ou sem nome o card sumiria no meio da frase ("O olfato do  é..."): a copy é
  // espécie-aware E interpola o nome, então a ausência de qualquer um dos dois tira o card, não
  // degrada a frase.
  if (!species || !petName) return null;
  return t(`dailyDigest.discovery.${species}.${discoveryIndexFor(now)}`, { name: petName });
}
