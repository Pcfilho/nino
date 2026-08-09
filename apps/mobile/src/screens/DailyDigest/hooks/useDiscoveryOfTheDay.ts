import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';

export const DISCOVERY_COUNT = 8;

export function discoveryIndexFor(now: Date, count = DISCOVERY_COUNT): number {
  const startOfYear = Date.UTC(now.getFullYear(), 0, 1);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today - startOfYear) / 86_400_000) % count;
}

export function useDiscoveryOfTheDay(
  species: Species | null | undefined,
  petName: string | null | undefined,
  now = new Date()
): string | null {
  const { t } = useTranslation();
  if (!species || !petName) return null;
  return t(`dailyDigest.discovery.${species}.${discoveryIndexFor(now)}`, { name: petName });
}
