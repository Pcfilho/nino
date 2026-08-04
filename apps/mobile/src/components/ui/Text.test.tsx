import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { Text } from './Text';

// Aconchego Morno (#223): Quicksand nos headings/ênfase, Nunito Sans no corpo — resolvido por
// PESO (font-bold/font-semibold no className), não por tamanho. Ver Text.tsx pro porquê.
describe('Text (#223 — resolução automática de fontFamily por peso)', () => {
  it('sem peso explícito: Nunito Sans Regular (corpo)', async () => {
    const { getByText } = await render(<Text>Oi</Text>);
    expect(getByText('Oi').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: 'NunitoSans_400Regular' })])
    );
  });

  it('font-bold: Quicksand Bold — mesmo em textos pequenos (não depende do tamanho)', async () => {
    const { getByText } = await render(<Text className="text-xs font-bold">01</Text>);
    expect(getByText('01').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: 'Quicksand_700Bold' })])
    );
  });

  it('font-semibold: Quicksand SemiBold', async () => {
    const { getByText } = await render(<Text className="text-lg font-semibold">Título</Text>);
    expect(getByText('Título').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: 'Quicksand_600SemiBold' })])
    );
  });

  it('text-base font-semibold (ex.: label de botão do Button.tsx): também Quicksand — peso manda, não o tamanho', async () => {
    const { getByText } = await render(<Text className="text-base font-semibold">Continuar</Text>);
    expect(getByText('Continuar').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: 'Quicksand_600SemiBold' })])
    );
  });

  it('style explícito do chamador vence o default', async () => {
    const { getByText } = await render(<Text style={{ fontFamily: 'CustomFont' }}>Oi</Text>);
    expect(getByText('Oi').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: 'CustomFont' })])
    );
  });
});

// docs/design/padroes-de-tela.md §4: cinco grafias para "isto é um título" coexistiam porque o
// Text aceitava qualquer className e não oferecia papel nenhum.
describe('Text — role tipográfico (padroes-de-tela.md §4)', () => {
  const classNameDe = async (node: ReactElement) => {
    const { getByText } = await render(node);
    return getByText('Oi').props.className as string;
  };

  it.each([
    ['display', 'text-3xl font-bold'],
    ['title', 'text-2xl font-bold'],
    ['heading', 'text-xl font-semibold'],
    ['body', 'text-base'],
    ['label', 'text-sm font-medium'],
    ['caption', 'text-xs text-ink-soft'],
  ] as const)('role="%s" monta exatamente as classes da tabela: %s', async (role, classes) => {
    const className = await classNameDe(<Text role={role}>Oi</Text>);
    for (const classe of classes.split(' ')) {
      expect(className.split(' ')).toContain(classe);
    }
  });

  // `caption` é o único role que traz cor: `text-ink-soft` tem que DERRUBAR o `text-foreground`
  // do default, senão a legenda nasce grafite e o role vira decoração.
  it('role="caption" derruba o text-foreground do default (senão a cor do papel não chega)', async () => {
    const className = await classNameDe(<Text role="caption">Oi</Text>);
    expect(className.split(' ')).toContain('text-ink-soft');
    expect(className.split(' ')).not.toContain('text-foreground');
  });

  // O role é DEFAULT, não lei. Se as classes dele entrassem DEPOIS do className, o twMerge faria
  // o role vencer o chamador — e o único sintoma seria a tela renderizando o tamanho errado.
  it('className do chamador vence o role: heading + text-2xl renderiza 2xl', async () => {
    const className = await classNameDe(
      <Text role="heading" className="text-2xl">
        Oi
      </Text>
    );
    expect(className.split(' ')).toContain('text-2xl');
    expect(className.split(' ')).not.toContain('text-xl');
  });

  it('className do chamador vence o role também na COR (caption + text-foreground)', async () => {
    const className = await classNameDe(
      <Text role="caption" className="text-foreground">
        Oi
      </Text>
    );
    expect(className.split(' ')).toContain('text-foreground');
    expect(className.split(' ')).not.toContain('text-ink-soft');
  });

  // A família cai do PESO do role (#223), sem nenhum role declarar fontFamily.
  it.each([
    ['display', 'Quicksand_700Bold'],
    ['title', 'Quicksand_700Bold'],
    ['heading', 'Quicksand_600SemiBold'],
    ['body', 'NunitoSans_400Regular'],
    ['label', 'NunitoSans_600SemiBold'],
    ['caption', 'NunitoSans_400Regular'],
  ] as const)('role="%s" resolve a família pelo peso: %s', async (role, familia) => {
    const { getByText } = await render(<Text role={role}>Oi</Text>);
    expect(getByText('Oi').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ fontFamily: familia })])
    );
  });

  // A cerca da retrocompatibilidade: sem role, a saída é a de antes do §4, classe por classe.
  it('sem role: className idêntico ao de antes (só o text-foreground do default)', async () => {
    expect(await classNameDe(<Text>Oi</Text>)).toBe('text-foreground');
  });

  it('sem role e com className: idêntico ao cn("text-foreground", className) de antes', async () => {
    expect(await classNameDe(<Text className="mt-1 text-sm text-ink-soft">Oi</Text>)).toBe(
      'mt-1 text-sm text-ink-soft'
    );
  });
});
