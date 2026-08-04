# Nino — guidelines de design nativo iOS + Liquid Glass

> 2026-07-20 · Consolidação da pesquisa (X + docs Expo/Apple + skills oficiais `expo-native-ui`
> e `expo-router` instaladas no repo) pra diretiva do Paulo: **Liquid Glass + layout nativo
> iOS na V1, mantendo os tokens do Aconchego Morno**. Complementa `apps/mobile/CONTEXT.md`;
> execução via issues do board. Stack assumida: Expo SDK 56 · RN 0.85 · New Arch · expo-router
> · NativeWind v5.

## 0. Princípio-mestre

**Glass é MATERIAL, não paleta.** O Aconchego Morno segue dono de cor/tipo/forma; Liquid
Glass entra só onde o iOS usaria vidro nativamente — camadas que **flutuam sobre conteúdo**
(tab bar, controles sobre mídia, sheets). O mercado já tratou o material como expectativa
(Instagram adotou; "addicted to Liquid Glass sheets" viraliza) — usuário iOS nota a ausência.
E a régua de gosto continua sendo a do Beto: *"premium apps don't have heavy blur effects
that tank performance"* — pouco vidro, no lugar certo.

## 1. Native feel de graça (usar o router, não recriar)

O caminho barato pro feeling nativo é **deixar o expo-router renderizar UIKit**:

| Padrão | API | Nota |
|---|---|---|
| Tab bar com glass (iOS 26) | `NativeTabs` (`expo-router/unstable-native-tabs`) | alpha; `minimizeBehavior="onScrollDown"`, `role="search"`; máx 5 tabs Android; `ThemeProvider` desde o dia 1 (bug de flicker no dark) |
| Headers/large title | `<Stack>` nativo aninhado na rota | native tabs não têm header próprio |
| Busca nativa na tela | `Stack.SearchBar` (`placement`, `onChangeText`) | padrão iOS 26 |
| Sheets | `presentation: 'formSheet'` + `sheetAllowedDetents` | `fitToContents` exige sizing explícito; grabber iOS-only; Android máx 3 detents, sem header nativo dentro |
| Transições | zoom transitions (Router v6+) | ver skill `expo-router/references/zoom-transitions.md` |
| Link previews | `<Link>` com preview nativo (Router v6+) | segurar-para-preview, padrão iOS |
| Toolbars | Stack Toolbar / bottom placement / bottom accessory | ver `toolbar-and-headers.md` da skill |

## 2. Materiais: glass e blur

- **`expo-glass-effect`** (instalar SEMPRE via `npx expo install`; versiona com o SDK):
  `GlassView` (`glassEffectStyle` 'regular'|'clear'|objeto animado, `tintColor` — é ASSIM que
  se coloriza, nunca `backgroundColor`), `GlassContainer spacing` (merge de formas próximas),
  `isLiquidGlassAvailable()` + `isGlassEffectAPIAvailable()` (betas do iOS 26 sem a API
  crasham — issue expo/expo#40911).
- **`expo-blur`** como fallback iOS < 26: preferir tints `systemMaterial*` (adaptam ao dark
  mode); `borderRadius` exige `overflow: 'hidden'`.
- **Árvore de decisão obrigatória** (encapsular num componente único, ex. `<FloatingSurface>`;
  o resto do app NÃO importa expo-glass-effect direto):
  1. `isGlassEffectAPIAvailable()`? não → nunca renderizar GlassView
  2. `isLiquidGlassAvailable()`? não (iOS<26/Android) → BlurView (iOS) / superfície sólida
     Material-adjacente (Android — não simular vidro)
  3. `AccessibilityInfo.isReduceTransparencyEnabled()`? true → superfície sólida
  4. SEMPRE dar estilo de fallback — sem ele o elemento **some** em iOS antigo (alerta Beto).

### Gotchas duros (issues reais)

1. **`opacity` mata o glass** (no GlassView OU em qualquer pai) — vira View comum sem aviso
   (#41024). Fade só via `glassEffectStyle {animate, animationDuration}`. Classes
   NativeWind `opacity-*` quebram silenciosamente.
2. **NativeWind × GlassView**: `bg-*` não funciona (é UIVisualEffectView; usar `tintColor`);
   cantos individuais (`rounded-tl-*`) tiveram regressão (#40778) — preferir `borderRadius`
   único; dark mode por classe não atualiza o material ao vivo (#43743) — remontar com `key`.
3. **Glass sobre foto** (reveal!): legibilidade despenca sobre pelagem — `'regular'` (não
   `'clear'`) + scrim/gradiente sob texto.
4. **Custo**: nada de glass em item de lista; poucas superfícies grandes; agrupar com
   `GlassContainer`.

### Receita de formSheet (da skill local `expo-router/references/form-sheet.md`)

`presentation: "formSheet"` + `sheetAllowedDetents` + `headerTransparent: true` +
`contentStyle: { backgroundColor: "transparent" }` + `sheetGrabberVisible: true` — o
material do sheet vem do sistema. Footer fixo no sheet exige SDK 55+ (`flex: 1` no conteúdo).

### Design tooling oficial

Apple publicou bibliotecas do novo design system (Sketch/Figma templates, grids de ícone)
em **developer.apple.com/design/resources/** — anunciado pela Linda Dong (Apple Design,
x.com/lindadong/status/1932549226841714823). Usar nos protótipos antes de codar telas glass.

## 3. Craft rules (da skill oficial `expo-native-ui`, adaptadas ao repo)

- **SF Symbols via `expo-image`** com `source="sf:nome"` (recomendação atual da Expo — não
  `expo-symbols` nem `@expo/vector-icons`). Nos NativeTabs, `Icon sf=`.
- **Cores semânticas nativas**: API `Color` do expo-router (`Color.ios.label`,
  `Color.android.dynamic.*`) com `Platform.select` + fallback hex — adapta a dark mode e
  acessibilidade sozinha. **No Nino**: tokens do Aconchego continuam a fonte da marca;
  semânticos entram pra texto/separadores/fundos de sistema onde o nativo importa mais que o
  branding. Não passar `Color`/`PlatformColor` pra estilos do Reanimated (usar hex estático).
- **`borderCurve: 'continuous'`** em todo canto arredondado (squircle) salvo cápsulas.
- **Sombras via CSS `boxShadow`** — nunca shadow*/elevation legados.
- **Safe area**: `ScrollView contentInsetAdjustmentBehavior="automatic"` como primeiro filho
  de rotas em Stack (não SafeAreaView do RN); padding no `contentContainerStyle`.
- **Título da tela = título do Stack nativo**, nunca `<Text>` custom no topo.
- **Haptics** (`expo-haptics`) só em mudança de estado/decisão (confirmar dose, milestone) —
  nunca navegação/scroll; controles com haptic embutido (Switch nativo) de graça.
- **Animação**: entering/exiting em mudanças de estado; 150–300ms; anima só o que responde a
  uma ação do usuário. `fontVariant: 'tabular-nums'` em contadores.
- **Espera**: skeleton/shimmer (com mensagens rotativas na geração do cartoon), nunca spinner.
- `process.env.EXPO_OS` (não `Platform.OS`) · SDK 56+: importar navegação de
  `expo-router/react-navigation`, nunca `@react-navigation/*` direto.
- **Divergência consciente da skill**: a skill diz "inline styles, sem Tailwind" — o repo
  MANTÉM NativeWind v5 (regra do CLAUDE.md). Usar `style` prop pontualmente pro que classe
  não cobre (borderCurve, boxShadow, Color semântico) e respeitar os gotchas §2.

## 4. Mapa de aplicação no Nino (aprovado pelo Paulo, 19/07)

**Glass SIM**: tab bar futura (NativeTabs) · painel de ações do reveal (share/save/refazer,
tintColor morno + scrim) · sheets nativos pra confirmação de dose/registro rápido (o material
já vem do sistema — sem GlassView dentro) · headers/searchBar nativos (M2).
**Glass NÃO**: cards de saúde (conteúdo → sólido nos tokens + borderCurve) · mascote/telas
emocionais (o Nino é quente/opaco) · paywall (server-driven RevenueCat) · qualquer Android
(Material/sólido).

## Fontes

Docs: [glass-effect](https://docs.expo.dev/versions/latest/sdk/glass-effect/) ·
[native-tabs](https://docs.expo.dev/router/advanced/native-tabs/) ·
[modals/formSheet](https://docs.expo.dev/router/advanced/modals/) · HIG (App icons lido na
íntegra em 19/07 — ver `docs/research/app-icon-study.md` §4a). Skills locais:
`.claude/skills/expo-native-ui` (+references) · `.claude/skills/expo-router` (+references).
Issues: expo/expo #40911 · #41024 · #40778 · #43743. X: thread Expo Router v6
(x.com/expo/status/1966163245976400228) · Baconbrix glass tabs
(x.com/Baconbrix/status/1966532259466592401) · Beto "premium apps"
(x.com/betomoedano/status/2062532323573203088). Pool: `docs/research/x-pool/` (levas 1–5).
