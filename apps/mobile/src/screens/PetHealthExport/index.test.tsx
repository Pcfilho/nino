jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
  Stack: { Screen: () => null },
}));

const mockCreateMutation = {
  mutateAsync: jest.fn(async () => undefined),
  data: null as unknown,
  isPending: false,
  isError: false,
  reset: jest.fn(),
};
const mockRevokeMutation = {
  mutateAsync: jest.fn(async () => undefined),
  isPending: false,
  isError: false,
};
jest.mock('@/hooks/queries/usePetHealthExport', () => ({
  useCreatePetHealthExport: () => mockCreateMutation,
  useRevokePetHealthExport: () => mockRevokeMutation,
}));

import { render } from '@testing-library/react-native';

import '@/i18n';

import { PetHealthExportScreen } from './index';

// Acha o primeiro nó de um tipo na árvore de `toJSON()` — mesmo helper usado em
// PetProfile/MedicationCalendar/DietPlan pra inspecionar props de componentes nativos
// (ex.: ScrollView) sem depender de UNSAFE_getByType (removido no RNTL v14).
function findNode(tree: unknown, type: string): { props: Record<string, unknown> } | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown; props?: Record<string, unknown> };
    if (candidate.type === type) return candidate as { props: Record<string, unknown> };
    if (candidate.children) {
      const found = findNode(candidate.children, type);
      if (found) return found;
    }
  }
  return null;
}

describe('PetHealthExportScreen (#195, header nativo headerLargeTitle)', () => {
  it('ScrollView usa contentInsetAdjustmentBehavior="automatic" — mesmo padrão de vaccinations/weights/medications/pet-profile', async () => {
    const { toJSON } = await render(<PetHealthExportScreen />);

    const scrollView = findNode(toJSON(), 'RCTScrollView') ?? findNode(toJSON(), 'ScrollView');
    expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
  });
});
