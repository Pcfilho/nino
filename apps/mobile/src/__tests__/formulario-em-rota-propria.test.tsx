// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH, rota própria): as telas de formulário
// deixam de ser estado local da lista e passam a ser ROTA. Esta cerca prova a metade que os testes
// de componente não alcançam: que existe um MÓDULO DE ROTA, sob `src/app/(tabs)/(health)/`, cujo
// default export renderiza o formulário. Um componente de formulário perfeito e sem arquivo de rota
// passaria nos testes de `screens/` e continuaria inalcançável para o tutor.
//
// Por que este arquivo mora em `src/__tests__/` e não ao lado da rota: `scripts/check-route-test-`
// `files.js` reprova qualquer `*.test.tsx` dentro de `src/app/` — o `require.context` do Expo Router
// não filtra testes, e o arquivo entraria no bundle de produção (#234). O import é pelo alias
// `@/app/...`, mesmo padrão de `app-index.test.tsx`.
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string; coreVaccineKey?: string } = { petId: 'pet-1' };
// As `jest.fn()` nascem DENTRO da fábrica de propósito: `babel-plugin-jest-hoist` sobe o `jest.mock`
// acima dos imports, então uma referência a um `const` do módulo de teste é lida antes de existir e
// o mock entrega `router: undefined` (medido aqui: "Cannot read properties of undefined (reading
// 'push')"). Recuperamos as mesmas funções pelo próprio import, abaixo.
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true })),
}));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));
jest.mock('expo-file-system', () => ({
  File: class MockFile {
    async base64() {
      return '';
    }
  },
}));

const mockPetProfileCreate = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => ({ data: null, isLoading: false, error: null }),
  usePetProfileById: () => ({ data: null, isLoading: false, error: null }),
  useCreatePetProfile: () => mockPetProfileCreate,
  useUpdatePetProfile: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
}));
const mockWeightCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useWeights', () => ({
  useWeights: () => ({ data: [], isLoading: false, error: null }),
  useCreateWeight: () => mockWeightCreate,
  useUpdateWeight: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
  useDeleteWeight: () => ({ mutateAsync: jest.fn(), error: null }),
}));
const mockRecordCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useMedicalRecords', () => ({
  useMedicalRecords: () => ({ data: [], isLoading: false, error: null }),
  useCreateMedicalRecord: () => mockRecordCreate,
  useUpdateMedicalRecord: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
  useDeleteMedicalRecord: () => ({ mutateAsync: jest.fn(), error: null }),
}));
const mockMedicationCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useMedications', () => ({
  useMedications: () => ({ data: [], isLoading: false, error: null, refetch: jest.fn() }),
  useMedicationAgenda: () => ({ data: [], isLoading: false, error: null }),
  useCreateMedication: () => mockMedicationCreate,
  useUpdateMedication: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
  useDeleteMedication: () => ({ mutateAsync: jest.fn(), error: null }),
  useConfirmDose: () => ({ mutateAsync: jest.fn(), error: null }),
}));
const mockDietCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useDiets', () => ({
  useDiets: () => ({ data: [], isLoading: false, error: null }),
  useDietReminderFlag: () => ({ data: false, isPending: false }),
  useCreateDiet: () => mockDietCreate,
  useUpdateDiet: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
  useDeleteDiet: () => ({ mutateAsync: jest.fn(), error: null }),
}));
const mockImmunizationCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useImmunizations', () => ({
  useImmunizations: () => ({ data: [], isLoading: false, error: null }),
  useCoreVaccinationWallet: () => ({ data: undefined, isLoading: false, error: null }),
  useCreateImmunization: () => mockImmunizationCreate,
  useUpdateImmunization: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
  useDeleteImmunization: () => ({ mutateAsync: jest.fn(), error: null }),
}));

import fs from 'node:fs';
import path from 'node:path';

import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import PetProfileFormRoute from '@/app/(tabs)/(pet-profile)/pet-profile-form';
import DietPlanRoute from '@/app/(tabs)/(health)/diet-plan';
import MedicationTreatmentRoute from '@/app/(tabs)/(health)/medication-treatment';
import ImmunizationRoute from '@/app/(tabs)/(health)/immunization';
import MedicalRecordRoute from '@/app/(tabs)/(health)/medical-record';
import WeightEntryRoute from '@/app/(tabs)/(health)/weight-entry';

describe('as rotas de formulário existem e renderizam o formulário (#404 regra 1)', () => {
  beforeEach(() => {
    mockParams = { petId: 'pet-1' };
    mockWeightCreate.mutateAsync.mockClear();
    mockRecordCreate.mutateAsync.mockClear();
    mockImmunizationCreate.mutateAsync.mockClear();
    mockDietCreate.mutateAsync.mockClear();
    mockMedicationCreate.mutateAsync.mockClear();
    mockPetProfileCreate.mutateAsync.mockClear();
    mockRouter.back.mockClear();
  });

  it('/weight-entry renderiza o formulário de peso e salva por ele', async () => {
    const screen = await render(<WeightEntryRoute />);

    expect(screen.getByTestId('weight-entry-form')).toBeTruthy();
    expect(screen.getByTestId('weight-date-input')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('weight-value-input'), '12,5');
    await fireEvent.press(screen.getByTestId('weight-save'));

    expect(mockWeightCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ weightKg: 12.5 })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('/medical-record renderiza o formulário de registro médico e salva por ele', async () => {
    const screen = await render(<MedicalRecordRoute />);

    expect(screen.getByTestId('medical-record-form')).toBeTruthy();
    expect(screen.getByTestId('medical-record-date-input')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('medical-record-title-input'), 'Exame de rotina');
    await fireEvent.press(screen.getByTestId('medical-record-save'));

    expect(mockRecordCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Exame de rotina' })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('/immunization renderiza o formulário da carteira de vacinação e salva por ele', async () => {
    const screen = await render(<ImmunizationRoute />);

    expect(screen.getByTestId('vaccination-form')).toBeTruthy();
    expect(screen.getByTestId('vaccination-administered-input')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('vaccination-name-input'), 'Giardia');
    await fireEvent.press(screen.getByTestId('vaccination-save'));

    expect(mockImmunizationCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ name: 'Giardia' }) })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('/diet-plan renderiza o formulário do plano de alimentação e salva por ele', async () => {
    const screen = await render(<DietPlanRoute />);

    expect(screen.getByTestId('diet-form')).toBeTruthy();
    expect(screen.getByTestId('diet-time-0')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('diet-food-input'), 'Ração');
    await fireEvent.changeText(screen.getByTestId('diet-portion-input'), '80');
    await fireEvent.press(screen.getByTestId('diet-save'));

    expect(mockDietCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ foodName: 'Ração' }) })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('/medication-treatment renderiza o formulário de tratamento e salva por ele', async () => {
    const screen = await render(<MedicationTreatmentRoute />);

    expect(screen.getByTestId('medication-form')).toBeTruthy();
    expect(screen.getByTestId('medication-time-0')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent.press(screen.getByTestId('medication-save'));

    expect(mockMedicationCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ name: 'Amoxicilina' }) })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  // A sexta e última das telas do #404 — e a única fora do stack de Saúde: o cadastro do pet mora
  // no grupo `(pet-profile)`, com a lista dele.
  it('/pet-profile-form renderiza o cadastro do pet e salva por ele', async () => {
    const screen = await render(<PetProfileFormRoute />);

    expect(screen.getByTestId('pet-profile-form')).toBeTruthy();
    expect(screen.getByTestId('pet-profile-species-dog')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await fireEvent.press(screen.getByTestId('pet-profile-save'));

    expect(mockPetProfileCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Bidu' })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  // O teste de grafo (`saude-tab-stack-navigation.test.tsx`) monta as rotas a partir de um MAPA
  // escrito à mão — ele prova o comportamento dada a posição, não a posição. Esta asserção fecha
  // esse vão lendo o disco: o arquivo está no grupo `(health)` (balde 2, a barra de tabs
  // sobrevive) e NÃO na raiz de `app/`, que é onde um sheet moraria e é a assinatura do defeito
  // que a §3.1 do doc manda grepar.
  it('as seis rotas de formulário moram no stack da tab DONA da lista, não na raiz de app/ (onde um sheet moraria)', () => {
    const APP = path.join(__dirname, '..', 'app');

    // O grupo é parte da asserção: cada formulário mora no stack da tab DONA da lista dele — as
    // cinco de Saúde em `(health)`, o cadastro do pet em `(pet-profile)`. Um formulário no grupo
    // errado empurraria dentro da tab errada, e nenhum teste de componente veria isso.
    const grupoPorRota: Record<string, string> = {
      'weight-entry': '(health)',
      'medical-record': '(health)',
      immunization: '(health)',
      'diet-plan': '(health)',
      'medication-treatment': '(health)',
      'pet-profile-form': '(pet-profile)',
    };

    const outroGrupo = (grupo: string) => (grupo === '(health)' ? '(pet-profile)' : '(health)');

    for (const [nome, grupo] of Object.entries(grupoPorRota)) {
      expect(fs.existsSync(path.join(APP, '(tabs)', grupo, `${nome}.tsx`))).toBe(true);
      expect(fs.existsSync(path.join(APP, `${nome}.tsx`))).toBe(false);
      // A ausência no OUTRO grupo é o que torna o mapa acima carregável de verdade: sem ela, uma
      // CÓPIA da rota no grupo errado (duas rotas com o mesmo nome, em stacks diferentes) passaria
      // — medido, foi o único caso em que esta cerca nasceu verde contra a mutação.
      expect(fs.existsSync(path.join(APP, '(tabs)', outroGrupo(grupo), `${nome}.tsx`))).toBe(false);
    }

    // CONTROLE POSITIVO: sem ele o `toBe(false)` acima é verde com uma sonda quebrada (caminho
    // errado devolve `false` para tudo, sempre). `share-format.tsx` é um sheet de verdade na raiz.
    expect(fs.existsSync(path.join(APP, 'share-format.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(APP, '(tabs)', '(health)', 'weights.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(APP, '(tabs)', '(pet-profile)', 'pet-profile.tsx'))).toBe(true);
  });
});
