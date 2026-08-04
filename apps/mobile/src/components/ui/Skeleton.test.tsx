import { render } from '@testing-library/react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';

import { Skeleton } from './Skeleton';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn() }));

const mockedUseReduceMotion = useReduceMotion as jest.MockedFunction<typeof useReduceMotion>;

function flattenStyle(style: unknown): Record<string, unknown> {
  return Object.assign({}, ...(Array.isArray(style) ? style.flat(Infinity) : [style]));
}

describe('Skeleton', () => {
  beforeEach(() => {
    mockedUseReduceMotion.mockReturnValue(false);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renderiza o bloco com o testID recebido', async () => {
    const { getByTestId } = await render(<Skeleton testID="sk" className="h-11 w-40" />);

    expect(getByTestId('sk')).toBeTruthy();
  });

  // O bloco é BURRO de propósito: tamanho e raio vêm do chamador, porque as duas formas que ele
  // substitui são incompatíveis entre si (bolha 160×44 no chat, quadro 240×240 na geração).
  it('o tamanho vem do className do chamador, não de uma forma própria', async () => {
    const { getByTestId } = await render(<Skeleton testID="sk" className="h-11 w-40" />);

    expect(getByTestId('sk').props.className).toContain('h-11');
    expect(getByTestId('sk').props.className).toContain('w-40');
  });

  it('mantém a superfície muted mesmo quando o chamador passa className', async () => {
    const { getByTestId } = await render(<Skeleton testID="sk" className="h-11 w-40" />);

    expect(getByTestId('sk').props.className).toContain('bg-muted');
  });

  // Reduce Motion não pode simplesmente congelar o pulso no meio: o shimmer é o único conteúdo
  // do slot, então parado ele precisa ficar OPACO. Um `opacity: 0.5` estático leria como bloco
  // meio apagado, não como espaço reservado.
  it('com Reduce Motion fica estático e opaco (opacity 1), não parado no meio do pulso', async () => {
    mockedUseReduceMotion.mockReturnValue(true);

    const { getByTestId } = await render(<Skeleton testID="sk" className="h-11 w-40" />);

    expect(flattenStyle(getByTestId('sk').props.style).opacity).toBe(1);
  });

  // Valor EXATO (o piso do pulso), não um `not.toBe(1)`: se o estilo animado não fosse
  // avaliado no ambiente de teste, `opacity` viria `undefined` e a negativa passaria sozinha —
  // a asserção mediria o runtime do Reanimated em vez do componente.
  it('sem Reduce Motion o bloco nasce no piso do pulso (0.5), não opaco', async () => {
    const { getByTestId } = await render(<Skeleton testID="sk" className="h-11 w-40" />);

    expect(flattenStyle(getByTestId('sk').props.style).opacity).toBe(0.5);
  });
});
