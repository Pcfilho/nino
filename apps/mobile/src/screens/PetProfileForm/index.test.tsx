jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
}));

// O estado da query é MUTÁVEL de propósito (docs/agents/cercas-de-teste.md): nesta tela o modo
// (criar × editar) É o estado da query, então o defeito plausível é TEMPORAL — montar antes de ela
// assentar e ficar preso no modo errado. Um mock com objeto congelado apagaria essa dimensão.
const mockProfileQuery: { data: unknown; isLoading: boolean; error: unknown } = {
  data: null,
  isLoading: false,
  error: null,
};
const mockCreateMutation = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null as unknown,
};
const mockUpdateMutation = {
  mutateAsync: jest.fn(async (..._args: unknown[]) => undefined),
  isPending: false,
  error: null as unknown,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfileQuery,
  useCreatePetProfile: () => mockCreateMutation,
  useUpdatePetProfile: () => mockUpdateMutation,
}));

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { PET_BASE_COLOR_MAX_LENGTH, PET_BREED_MAX_LENGTH, PET_NAME_MAX_LENGTH } from '@nino/shared';
import { router } from 'expo-router';

import '@/i18n';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { PetProfileFormScreen } from './index';

// Todos os nós de um tipo na árvore de `toJSON()` — a cerca do #575 precisa olhar TODO `TextInput`,
// não um: o defeito volta pelo campo que ninguém inspecionou.
function findAllNodes(tree: unknown, type: string): { props: Record<string, unknown> }[] {
  const nodes = Array.isArray(tree) ? tree : [tree];
  const found: { props: Record<string, unknown> }[] = [];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as {
      type?: string;
      children?: unknown;
      props?: Record<string, unknown>;
    };
    if (candidate.type === type) found.push(candidate as { props: Record<string, unknown> });
    if (candidate.children) found.push(...findAllNodes(candidate.children, type));
  }
  return found;
}

const savedProfile = {
  id: 'pet-1',
  name: 'Thor',
  species: 'dog',
  sizeCategory: 'large',
  breed: 'Golden Retriever',
  baseColor: 'caramelo',
  birthdate: '2023-01-01',
  birthdateIsEstimated: false,
  sex: 'm',
  neutered: true,
  photoUri: 'https://cdn.nino.pet/pets/pet-1/photo.jpg',
  avatarUri: 'https://cdn.nino.pet/jobs/job-1/portrait.png',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function reset() {
  mockProfileQuery.data = null;
  mockProfileQuery.isLoading = false;
  mockProfileQuery.error = null;
  mockCreateMutation.mutateAsync.mockClear();
  mockUpdateMutation.mutateAsync.mockClear();
  (router.back as jest.Mock).mockClear();
  (router.push as jest.Mock).mockClear();
  useOnboardingStore.getState().reset();
}

describe('PetProfileFormScreen (#404 regra 1, o cadastro do pet em rota própria)', () => {
  beforeEach(reset);

  it('sem perfil no cache, salva um pet novo e volta pela pilha (nenhum caminho de volta a construir)', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    expect(mockCreateMutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Bidu' })
    );
    expect(mockUpdateMutation.mutateAsync).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('com perfil no cache, os campos nascem semeados dele e salvar chama update', async () => {
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.value).toBe('Thor');
    expect(screen.getByTestId('pet-profile-breed-input').props.value).toBe('Golden Retriever');
    expect(screen.getByTestId('pet-profile-species-dog').props.accessibilityState.selected).toBe(
      true
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    expect(mockUpdateMutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'pet-1' })
    );
    expect(mockCreateMutation.mutateAsync).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  // A RUGA desta tela: o contrato de params é VAZIO, então o MODO (criar × editar) é o estado da
  // query. Montar com ela em voo faria o formulário nascer em "criar" e nunca se corrigir — salvar
  // chamaria `create` para um tutor que já tem pet, criando um SEGUNDO. É por isso que o portão
  // vale para os dois modos, e não só para editar como nas outras cinco telas.
  it('enquanto o perfil não chegou, o formulário NÃO monta: o modo depende do cache', async () => {
    mockProfileQuery.data = null;
    mockProfileQuery.isLoading = true;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-form-loading')).toBeTruthy();
    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
    expect(screen.queryByTestId('pet-profile-name-input')).toBeNull();
    expect(screen.queryByTestId('pet-profile-save')).toBeNull();
  });

  it('erro ao carregar o perfil mostra erro de sistema (destructive), não um formulário de criação', async () => {
    mockProfileQuery.error = new Error('rede');

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-form-error').props.className).toContain('destructive');
    expect(screen.queryByTestId('pet-profile-form')).toBeNull();
  });

  // #185: o seletor de `useOnboardingStore` semeia a CRIAÇÃO (nome e espécie que o funil já
  // descobriu). O teste vivia no perfil porque o formulário morava lá; a semente veio com ele.
  it('semeia a criação com nome/espécie do onboarding, e sem loop de render (#185)', async () => {
    useOnboardingStore.getState().setPetName('Frajola');
    useOnboardingStore.getState().setVisionIdentity({
      species: 'cat',
      breedGuess: null,
      baseColor: null,
      coatLength: null,
      earType: null,
      faceShape: null,
      confidence: 1,
    });

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.value).toBe('Frajola');
    expect(screen.getByTestId('pet-profile-species-cat').props.accessibilityState.selected).toBe(
      true
    );
  });

  it('editar não semeia do onboarding: o pet salvo ganha do funil', async () => {
    useOnboardingStore.getState().setPetName('Frajola');
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.value).toBe('Thor');
  });

  // A rota é o cadastro, não o documento: o cartão de identidade, o CTA de novo cartoon e os
  // atalhos de compartilhar/exportar ficaram na tela de perfil.
  it('a rota é só o formulário: nada do documento do pet veio junto', async () => {
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);

    expect(screen.queryByTestId('pet-profile-view')).toBeNull();
    expect(screen.queryByTestId('pet-profile-new-cartoon')).toBeNull();
    expect(screen.queryByTestId('pet-profile-share-cards')).toBeNull();
    expect(screen.queryByTestId('pet-profile-edit')).toBeNull();
    expect(screen.queryByTestId('pet-profile-cancel')).toBeNull();
  });
});

// #404 (padrão canônico de formulário) — as cercas que moravam em `PetProfile/index.test.tsx` e
// atravessaram com o formulário, agora sem o `fireEvent.press('pet-profile-create')` que cada uma
// precisava para abrir o form inline.
describe('PetProfileFormScreen (#404, formulário canônico)', () => {
  beforeEach(reset);

  it('regra 4/5 — "Salvar" fica fora da área rolável, sempre alcançável', async () => {
    const screen = await render(<PetProfileFormScreen />);

    const scroll = within(screen.getByTestId('pet-profile-form-scroll'));
    expect(scroll.getByTestId('pet-profile-form')).toBeTruthy();
    expect(scroll.queryByTestId('pet-profile-save')).toBeNull();
    expect(screen.getByTestId('pet-profile-save')).toBeTruthy();
  });

  it('regra 6 — nome usa teclado com autoCapitalize "words", e o maxLength vem do schema Zod (@nino/shared)', async () => {
    const screen = await render(<PetProfileFormScreen />);

    expect(screen.getByTestId('pet-profile-name-input').props.autoCapitalize).toBe('words');
    // Reverta pra um número solto (80, 120, 80 de novo) e este teste continua verde — a cerca é
    // que o VALOR venha da constante exportada, não que ele bata com um literal duplicado aqui.
    expect(screen.getByTestId('pet-profile-name-input').props.maxLength).toBe(PET_NAME_MAX_LENGTH);
    expect(screen.getByTestId('pet-profile-breed-input').props.maxLength).toBe(PET_BREED_MAX_LENGTH);
    expect(screen.getByTestId('pet-profile-color-input').props.maxLength).toBe(
      PET_BASE_COLOR_MAX_LENGTH
    );
  });

  it('regra 7 — raça longa demais mostra erro inline no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    // `maxLength` no `TextInput` só trava digitação num device real — em teste,
    // `fireEvent.changeText` escreve direto no estado, então isto exercita a validação Zod
    // (`createPetProfileSchema`) de verdade, não o corte do teclado.
    await fireEvent.changeText(
      screen.getByTestId('pet-profile-breed-input'),
      'a'.repeat(PET_BREED_MAX_LENGTH + 1)
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    // `…-breed-input-error` e não `…-breed-error`: o erro deixou de ser um `FieldError` solto ao
    // lado do campo e passou a ser a fatia de erro do próprio `TextField` (`padroes-de-tela.md`
    // §6), que deriva o testID do campo — mesma regra que o `DateField` já seguia.
    const fieldError = screen.getByTestId('pet-profile-breed-input-error');
    expect(fieldError.props.children).toBe('A raça não pode passar de 120 caracteres.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreateMutation.mutateAsync).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await fireEvent.changeText(
      screen.getByTestId('pet-profile-breed-input'),
      'a'.repeat(PET_BREED_MAX_LENGTH + 1)
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });
    expect(screen.getByTestId('pet-profile-breed-input-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('pet-profile-breed-input'), 'Vira-lata');
    expect(screen.queryByTestId('pet-profile-breed-input-error')).toBeNull();
  });

  // O erro da idade aproximada mora AGORA no campo que está na tela (`pet-profile-age-input`), e
  // não num `FieldError` compartilhado com o campo de nascimento que o interruptor acabou de
  // esconder: os dois são entradas alternativas do MESMO dado, e o erro tem que iluminar aquela
  // que o tutor está vendo. Consequência do `TextField` (`padroes-de-tela.md` §6) trazer a própria
  // fatia de erro — e o campo agora ganha também o perímetro de atenção, que antes não tinha.
  it('regra 7 — idade aproximada fora da faixa mostra erro no pêssego junto do campo visível, e NÃO salva', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await fireEvent.changeText(screen.getByTestId('pet-profile-name-input'), 'Bidu');
    await fireEvent(screen.getByTestId('pet-profile-estimated-toggle'), 'valueChange', true);
    await fireEvent.changeText(screen.getByTestId('pet-profile-age-input'), '200');

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    const fieldError = screen.getByTestId('pet-profile-age-input-error');
    expect(fieldError.props.children).toBe('Digite uma idade entre 0 e 50 anos.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreateMutation.mutateAsync).not.toHaveBeenCalled();
  });

  // ==========================================================================================
  // #575 · "Avatar do pet" era um `TextInput` com `keyboardType="url"`: o tutor recebia teclado
  // com `.com` para um campo que, por decisão do Paulo (26/07/2026), É o cartoon gerado pela IA.
  // As três cercas do #585 atravessaram inteiras — o campo não pode voltar na mudança de rota.
  // ==========================================================================================

  // A cerca do "não pode voltar": varre TODO `TextInput` da árvore, então ela cai igual se o
  // campo reaparecer com outro `testID`, outro rótulo ou dentro de outro `Field`.
  it('#575 — nenhum campo do formulário abre teclado de URL', async () => {
    const screen = await render(<PetProfileFormScreen />);

    const inputs = findAllNodes(screen.toJSON(), 'TextInput');
    // Sem esta linha, um formulário que deixasse de renderizar daria verde por vacuidade.
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.map((input) => input.props.keyboardType)).not.toContain('url');
  });

  it('#575 — o avatar não é digitável: no lugar do campo, a tela diz de onde ele vem', async () => {
    const screen = await render(<PetProfileFormScreen />);

    expect(screen.queryByTestId('pet-profile-avatar-input')).toBeNull();
    expect(screen.queryByTestId('pet-profile-photo-input')).toBeNull();
    expect(screen.getByTestId('pet-profile-avatar-note')).toBeTruthy();
  });

  // O campo saiu, o DADO não pode sair com ele: `avatarUri` é o cartoon adotado no signup
  // (`adoptAnonymousPortrait`, lado servidor) e `photoUri` pode existir de perfis antigos. Se o
  // `save()` mandasse `null` porque a tela não tem mais o campo, editar o nome do pet apagaria o
  // avatar dele — e nenhuma outra cerca desta tela veria isso.
  it('#575 — salvar o formulário preserva o avatar e a foto já guardados', async () => {
    mockProfileQuery.data = savedProfile;

    const screen = await render(<PetProfileFormScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-save'));
    });

    expect(mockUpdateMutation.mutateAsync).toHaveBeenCalledWith({
      id: 'pet-1',
      input: expect.objectContaining({
        avatarUri: 'https://cdn.nino.pet/jobs/job-1/portrait.png',
        photoUri: 'https://cdn.nino.pet/pets/pet-1/photo.jpg',
      }),
    });
  });

  // ==========================================================================================
  // #573/#586 · os três chips de porte não tinham affordance de ajuda nenhuma. O "?" na linha do
  // rótulo abre a rota `/size-reference` (sheet nativo, §4.2) com a ESPÉCIE do formulário — sem
  // a espécie a tabela mostrada é a do animal errado, e nada quebraria para avisar. O sheet é
  // empurrado de DENTRO desta rota agora, e sheet não pertence a stack nenhum: continua abrindo.
  // ==========================================================================================
  it('#573 — o "?" ao lado de "Porte" abre a rota de referência com a espécie do formulário', async () => {
    const screen = await render(<PetProfileFormScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-species-cat'));
    });
    (router.push as jest.Mock).mockClear();

    await act(async () => {
      fireEvent.press(screen.getByTestId('pet-profile-size-help'));
    });

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/size-reference',
      params: { species: 'cat' },
    });
  });

  // #404 (regra 2, DECISÃO DO DONO de 26/07/2026): `birthdate` é OPCIONAL e o picker nativo não
  // representa "sem data". Esta cerca prova o INVERSO das outras 5 telas de propósito: se alguém
  // "padronizar" isto pra `DateField`, o campo perde a capacidade de voltar a `null` e ela cai.
  it('regra 2 — data de nascimento continua TextInput livre (decisão já tomada, não redecidir)', async () => {
    const screen = await render(<PetProfileFormScreen />);

    const birthdateInput = screen.getByTestId('pet-profile-birthdate-input');
    expect(birthdateInput.type).toBe('TextInput');

    await fireEvent.changeText(birthdateInput, '2020-01-01');
    await fireEvent.changeText(birthdateInput, '');
    // Limpar de volta pra `null` — a affordance que um `DateField` sozinho não tem.
    expect(screen.getByTestId('pet-profile-birthdate-input').props.value).toBe('');
  });
});
