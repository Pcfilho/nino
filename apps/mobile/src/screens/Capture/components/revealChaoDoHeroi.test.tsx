import { render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';


jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({}),
  Stack: { Screen: () => null },
}));
jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn(), track: jest.fn() }));
jest.mock('@/hooks/useRating', () => ({
  useRating: () => ({ submit: jest.fn(async () => undefined), submitted: false, error: null }),
}));
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: jest.fn(async () => true),
  markPromptedForReview: jest.fn(async () => undefined),
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

let mockSourceSize: { width: number; height: number } = { width: 1024, height: 1024 };
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Image: (props: Record<string, unknown>) => {
      const onLoad = props.onLoad as ((mockEvent: unknown) => void) | undefined;
      React.useEffect(() => {
        onLoad?.({ source: { ...mockSourceSize } });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 1x ao montar, como o onLoad real.
      }, []);
      return <View testID={props.testID as string} />;
    },
  };
});

import '@/i18n';
import {
  CONTACT_SHADOW_HEIGHT,
  REVEAL_SIZE,
  SingleReveal,
  groundInsetForSource,
} from './SingleReveal';

const ANCHOR_TOLERANCE_PT = 4;

type NoRenderizado = { children?: unknown[]; props: Record<string, unknown> };

function descendentes(node: NoRenderizado): NoRenderizado[] {
  const out: NoRenderizado[] = [node];
  for (const child of node.children ?? []) {
    if (child && typeof child === 'object') out.push(...descendentes(child as NoRenderizado));
  }
  return out;
}

function flatHeight(style: unknown): number | undefined {
  return (StyleSheet.flatten(style as never) as { height?: number } | undefined)?.height;
}

function shadowBottom(style: unknown): number {
  const bottom = (StyleSheet.flatten(style as never) as { bottom?: number } | undefined)?.bottom;
  if (typeof bottom !== 'number') throw new Error('sombra de contato sem `bottom` numérico');
  return bottom;
}

async function renderRevealCarregado(source: { width: number; height: number }) {
  mockSourceSize = source;
  return await render(
    <SingleReveal
      jobId="job-1"
      portraitUrl="http://x/heroi.png"
      onRetake={() => {}}
      pendingShareChoice={null}
      onShareChoiceHandled={() => {}}
    />,
  );
}

describe('#285 — groundInsetForSource: onde a imagem termina dentro da caixa do herói', () => {
  it('cutout quadrado encosta na base da caixa — nada de tarja', () => {
    expect(groundInsetForSource(1024, 1024)).toBe(0);
  });

  it('cutout 2:1 deixa tarja embaixo, e é ELA que separa a base da caixa da base do pet', () => {
    expect(groundInsetForSource(1024, 512)).toBe(60);
  });

  it('cutout mais alto que largo continua encostado embaixo (a folga vai para as laterais)', () => {
    expect(groundInsetForSource(512, 1024)).toBe(0);
  });

  it('dimensão ausente ou degenerada vira 0, nunca NaN', () => {
    expect(groundInsetForSource(0, 0)).toBe(0);
    expect(groundInsetForSource(Number.NaN, 240)).toBe(0);
    expect(groundInsetForSource(-10, 240)).toBe(0);
  });
});

describe('#285 — a sombra de contato fica sob as PATAS (régua nino-guide.md §3.3)', () => {
  it('com o cutout quadrado, o centro da elipse cai na base do pet (±4pt)', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    const shadow = getByTestId('reveal-contact-shadow');
    const groundLine = 0;
    const shadowCenter = shadowBottom(shadow.props.style) + CONTACT_SHADOW_HEIGHT / 2;

    expect(Math.abs(shadowCenter - groundLine)).toBeLessThanOrEqual(ANCHOR_TOLERANCE_PT);
  });

  it('com o cutout 2:1, o centro SOBE junto com a tarja — a âncora é medida, não constante', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 512 });

    const shadow = getByTestId('reveal-contact-shadow');
    const groundLine = 60;
    const shadowCenter = shadowBottom(shadow.props.style) + CONTACT_SHADOW_HEIGHT / 2;

    expect(Math.abs(shadowCenter - groundLine)).toBeLessThanOrEqual(ANCHOR_TOLERANCE_PT);
  });

  it('a sombra divide a caixa do herói por construção — não é aritmética sobre o palco', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    const ground = getByTestId('reveal-hero-ground');

    expect(within(ground).getByTestId('reveal-contact-shadow')).toBeTruthy();
    expect(flatHeight(ground.props.style)).toBe(REVEAL_SIZE);
    expect(flatHeight(getByTestId('reveal-hero').props.style)).toBe(REVEAL_SIZE);
  });

  it('nada SÓLIDO volta para trás do pet — a cerca não depende do testID do disco', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    const stage = getByTestId('reveal-stage');
    const hero = getByTestId('reveal-hero');
    const heroSubtree = new Set(descendentes(hero));
    const atras = descendentes(stage).filter((node) => !heroSubtree.has(node));

    for (const node of atras) {
      const stopOpacity = (node.props as { stopOpacity?: number }).stopOpacity;
      if (typeof stopOpacity === 'number') {
        expect(stopOpacity).toBeLessThan(1);
      }

      const style = StyleSheet.flatten(node.props.style as never) as
        | { backgroundColor?: unknown; width?: number }
        | undefined;
      const pintado = style?.backgroundColor && style.backgroundColor !== 'transparent';
      if (pintado && typeof style?.width === 'number') {
        expect(style.width).toBeLessThan(REVEAL_SIZE * 0.75);
      }
    }
  });

  it('o suporte do herói existe NO REVEAL, não só enquanto carrega', async () => {
    const { getByTestId } = await renderRevealCarregado({ width: 1024, height: 1024 });

    expect(getByTestId('reveal-title')).toBeTruthy();
    expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
    expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
  });
});
