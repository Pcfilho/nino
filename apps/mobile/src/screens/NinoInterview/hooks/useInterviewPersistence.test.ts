const mockMutate = jest.fn();
let mockProfile: { data: { id: string } | undefined } = { data: undefined };

jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfile,
  useUpdatePetProfile: () => ({ mutate: mockMutate }),
}));

const mockCreateWeightMutate = jest.fn();
jest.mock('@/hooks/queries/useWeights', () => ({
  useCreateWeight: () => ({ mutate: mockCreateWeightMutate }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import { render } from '@testing-library/react-native';
import { createElement } from 'react';

import { EMPTY_ANSWERS, type InterviewAnswers } from '../carePlan';
import { useInterviewPersistence } from './useInterviewPersistence';

function answers(patch: Partial<InterviewAnswers> = {}): InterviewAnswers {
  return { ...EMPTY_ANSWERS, ...patch };
}

/** Monta um componente-sonda só pra capturar o retorno do hook (sem depender de renderHook). */
async function persistWith(input: InterviewAnswers): Promise<boolean> {
  let captured: ((value: InterviewAnswers) => boolean) | null = null;
  function Probe() {
    captured = useInterviewPersistence();
    return null;
  }
  await render(createElement(Probe));
  if (!captured) throw new Error('hook nao montou');
  return (captured as (value: InterviewAnswers) => boolean)(input);
}

describe('useInterviewPersistence (#346)', () => {
  beforeEach(() => {
    mockMutate.mockClear();
    mockCreateWeightMutate.mockClear();
    mockTrack.mockClear();
    mockProfile = { data: { id: 'pet-1' } };
  });

  it('nao descarta nada quando o perfil do pet ainda nao chegou: devolve false', async () => {
    mockProfile = { data: undefined };

    expect(await persistWith(answers({ ageBand: 'adult' }))).toBe(false);
    expect(mockMutate).not.toHaveBeenCalled();
  });

  // #341: o pet de quem pulou o nome no reveal foi criado como `common.petFallbackName`. Este
  // PATCH e o unico lugar que troca esse generico pelo nome de verdade; sem ele a resposta do
  // passo do nome morreria na tela e a conta seguiria com "seu pet" pra sempre.
  it('manda o nome respondido na entrevista, aparado', async () => {
    const ok = await persistWith(answers({ name: '  Frajola  ' }));

    expect(ok).toBe(true);
    expect(mockMutate).toHaveBeenCalledWith(
      { id: 'pet-1', input: { name: 'Frajola' } },
      expect.anything()
    );
  });

  it('nome ausente ou so espaco nunca vira PATCH: gravaria buraco por cima do que ja existe', async () => {
    expect(await persistWith(answers({ name: null }))).toBe(true);
    expect(await persistWith(answers({ name: '   ' }))).toBe(true);

    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('manda especie, raca, cor, nascimento estimado e porte', async () => {
    const ok = await persistWith(
      answers({
        species: 'dog',
        traits: { breed: 'vira-lata caramelo', color: 'caramelo', coat: 'pelo curto' },
        ageBand: 'adult',
        weightBand: 'sm',
      })
    );

    expect(ok).toBe(true);
    expect(mockMutate).toHaveBeenCalledTimes(1);
    const [{ id, input }] = mockMutate.mock.calls[0] as [
      { id: string; input: Record<string, unknown> },
    ];
    expect(id).toBe('pet-1');
    expect(input).toMatchObject({
      species: 'dog',
      breed: 'vira-lata caramelo',
      baseColor: 'caramelo',
      birthdateIsEstimated: true,
      sizeCategory: 'medium',
    });
    expect(input.birthdate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('NAO inventa medicao de peso: a faixa vira porte, nunca um valor em kg', async () => {
    await persistWith(answers({ species: 'cat', weightBand: 'lg' }));

    const [{ input }] = mockMutate.mock.calls[0] as [{ input: Record<string, unknown> }];
    expect(input.sizeCategory).toBe('large');
    expect(input).not.toHaveProperty('weight');
    expect(input).not.toHaveProperty('weightKg');
    expect(mockCreateWeightMutate).not.toHaveBeenCalled();
  });

  // #peso-digitado: ao contrario da faixa, o numero digitado E uma medicao de verdade — vira a
  // PRIMEIRA entrada da curva de peso (`/pets/:id/weights`, a mesma mutation do `WeightCurve`).
  it('peso digitado vira entrada da curva de peso, com o valor certo e medido hoje', async () => {
    await persistWith(answers({ species: 'dog', weightKg: 8.5 }));

    expect(mockCreateWeightMutate).toHaveBeenCalledTimes(1);
    const [weightInput] = mockCreateWeightMutate.mock.calls[0] as [
      { weightKg: number; measuredAt: string; notes: string | null },
    ];
    expect(weightInput.weightKg).toBe(8.5);
    expect(weightInput.measuredAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(weightInput.notes).toBeNull();
  });

  it('peso digitado deriva o porte do NUMERO, nao de faixa nenhuma', async () => {
    await persistWith(answers({ species: 'dog', weightKg: 30 }));

    const [{ input }] = mockMutate.mock.calls[0] as [{ input: Record<string, unknown> }];
    expect(input.sizeCategory).toBe('large'); // 30 kg de cao: acima do corte de 25
  });

  it('peso digitado NUNCA vai pro PATCH do perfil — so pro POST da curva', async () => {
    await persistWith(answers({ species: 'dog', weightKg: 8.5 }));

    const [{ input }] = mockMutate.mock.calls[0] as [{ input: Record<string, unknown> }];
    expect(input).not.toHaveProperty('weight');
    expect(input).not.toHaveProperty('weightKg');
  });

  it('sem peso nenhum (pulado) nao cria entrada de curva nenhuma', async () => {
    await persistWith(answers({ species: 'dog', ageBand: 'adult' }));

    expect(mockCreateWeightMutate).not.toHaveBeenCalled();
  });

  it('POST da curva falho deixa rastro, igual ao PATCH do perfil', async () => {
    await persistWith(answers({ weightKg: 8.5 }));

    const [, options] = mockCreateWeightMutate.mock.calls[0] as [
      unknown,
      { onError: (error: Error) => void } | undefined,
    ];
    expect(options?.onError).toEqual(expect.any(Function));

    options!.onError(new Error('network down'));

    expect(mockTrack).toHaveBeenCalledWith('nino_interview_persist_failed', {
      fields: 'weightKg',
      reason: 'network down',
    });
  });

  it('NAO inventa registro de vacina a partir do "em dia / nao sei / atrasada"', async () => {
    await persistWith(answers({ species: 'dog', vaccineStatus: 'behind' }));

    const [{ input }] = mockMutate.mock.calls[0] as [{ input: Record<string, unknown> }];
    expect(Object.keys(input)).toEqual(['species']);
  });

  it('o pelo confirmado nao vai pro perfil: nao existe coluna pra ele', async () => {
    await persistWith(answers({ traits: { breed: null, color: null, coat: 'pelo curto' } }));

    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('sem nada respondido nao faz request nenhum, e ainda assim resolve', async () => {
    expect(await persistWith(answers())).toBe(true);
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('DESPACHOU-E-FALHOU deixa rastro em vez de sumir calado', async () => {
    // O caso irmao (perfil ainda nao chegou) ja tinha `nino_interview_persist_deferred`. Este
    // aqui — o tutor respondeu a entrevista inteira e o PATCH morreu na rede — era invisivel.
    await persistWith(answers({ species: 'dog', ageBand: 'adult' }));

    const [, options] = mockMutate.mock.calls[0] as [
      unknown,
      { onError: (error: Error) => void } | undefined,
    ];
    expect(options?.onError).toEqual(expect.any(Function));

    options!.onError(new Error('network down'));

    expect(mockTrack).toHaveBeenCalledWith('nino_interview_persist_failed', {
      fields: 'birthdate,birthdateIsEstimated,species',
      reason: 'network down',
    });
  });
});
