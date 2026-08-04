# Spec 09 — Dark pass (aconchego no escuro)

> Frida (Design Director) · 2026-07-21 · Última spec da fila do Direction Pack v1 (§5).
> Referências: protótipo (seção "Home em dark"), `tokens.js` (`night` já existe),
> `native-ios-liquid-glass.md` (gotcha #43743: glass não atualiza tema ao vivo — remount
> com `key`), ThemeProvider já na raiz (`app/_layout.tsx`, desde o #234).
> Gate final: screenshot do Paulo (Home light×dark lado a lado).

## 1. Princípio

Dark do Nino **mantém o aconchego**: fundos marrom-quentes (não cinza-azulado), acentos
pêssego/menta com o MESMO matiz, mascote/cartoon intocados (os assets já carregam o
próprio contraste). O protótipo dark da Home é a referência canônica.

## 2. Token set dark (PROPOSTA — do protótipo, para `tokens.js`)

| Token | Valor | Papel (par light) |
|---|---|---|
| `night` | `#211D1A` | fundo (par de `background`) — **já existe** |
| `night-card` | `#2C2723` | superfície de card (par de `card`) |
| `night-bar` | `#1A1714` | tab bar/superfícies rebaixadas |
| `night-ink` | `#F3EDE4` | texto principal (par de `foreground`) |
| `night-ink-soft` | `#A89E94` | captions (par de `muted-foreground`) — conferir AA sobre `night-card` antes de fixar (regra sage-ink: matiz do protótipo, valor pelo contraste medido) |
| `night-border` | `rgba(255,255,255,.06)` | hairline (par de `border`) |

Acentos (`primary`, `brand-peach`, `mint`, `confirm`, `sage`) mantêm o hex — no protótipo
dark eles funcionam como estão; o que muda é o TEXTO SOBRE eles: **sobre acento em dark,
texto `night`** (o protótipo usa `#211D1A` sobre a pílula `#F2A57B`), não grafite.
Estratégia de implementação: pares semânticos no tailwind config (`dark:` variants), não
condicionais espalhadas.

## 3. Regras por superfície

- **Mascote/cartoon/celebrações:** assets inalterados; discos/glows ficam (o glow pêssego
  sobre `night` é bonito e o protótipo confirma).
- **Glass (FloatingSurface):** trocar tema → **remount com `key`** (#43743); fallbacks
  sólidos usam o par dark (`night-card`).
- **NativeTabs/formSheets/headers nativos:** o sistema resolve — não customizar à mão.
- **Gradientes festivos** (`paper-warm`, `mint-glow-*`): no dark viram tints sobre
  `night-card` com alpha baixo (o protótipo usa `rgba(168,195,160,.14)` no card verde) —
  sem tokens extras, alpha via style.
- **Paywall/consent/legal:** dark normal, zero tratamento especial.

## 4. Escopo e ordem (REGRA VIGENTE — endossada pelo Maestro 2026-07-21, veto do Paulo
pendente de leitura)

Dark completo NÃO bloqueia o build 8. Calibragem endossada:
- (a) **Tokens dark entram JÁ** (§2) — nenhuma tela nova nasce light-only.
- (b) **Toda spec nova traz a variante dark.** No gate do Paulo, o dark entra como shot
  **ADICIONAL** quando a tela implementar o dark — não bloqueia gate de tela light-only
  já em voo — e a decisão do Paulo é **UMA por tela cobrindo os dois modos** (custo de
  decisão não dobra).
- (c) Varredura das telas existentes: pós-build 8, tela a tela, começando por
  Hoje → Dr. Pet → Saúde.

## 5. Critérios de aceite

- [ ] Tokens §2 em `tokens.js` + pares `dark:` no tailwind config (com o AA do
      `night-ink-soft` conferido e ajustado se preciso).
- [ ] Home dark fiel ao protótipo (screenshot lado a lado light×dark pro gate).
- [ ] Glass com remount por `key` na troca de tema; texto sobre acento = `night` em dark.
- [ ] Regra (b) do §4 registrada no processo (specs novas trazem dark no gate).
