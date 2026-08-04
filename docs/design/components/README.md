# Componentes canonizados — o DS do Nino, por colheita

Esta pasta é o resíduo do que **sobreviveu ao olho do Paulo**, não uma biblioteca especulativa.
A lei está no `direction-pack-v1.md` §1 (*design system por colheita*): um padrão composto vira
componente **depois** de passar no gate visual pela segunda vez — nunca antes.

**O ciclo:** passa 2× no gate → auditoria de deriva (construído × escrito) → spec curta aqui →
a Mel extrai para `apps/mobile/src/components/ui/` → daí em diante **toda tela consome;
reimplementar inline vira CHANGES no review**.

**O que uma spec de colheita tem, sempre:** anatomia · props/variantes · quando usar e **quando
não** · réguas que o componente cumpre por construção (com a folga medida) · a deriva medida ·
as decisões tomadas na hora de escrever, **marcadas como novas** · o **censo de adoção**.

## Inventário

| componente | estado | origem |
|---|---|---|
| [`NinoGuide`](./nino-guide.md) — mascote-anfitrião com fala | **canonizado** 2026-07-22 (ordem direta do Paulo, sem esperar a 2ª aparição formal) | rework #280/#294/#293 |
| `EmptyState` | já é único no código; **spec de colheita pendente** | spec 03 · #266 |
| `ErrorState` — banner (micro-erro) × tela (contratempo) | **na fila**, aguarda 2º gate | adendo mascote-guia §4 |
| [Hierarquia de botões](./hierarquia-de-botoes.md) — 4 papéis, 2 tamanhos | **canonizada** 2026-07-22 (2ª colheita) — a lei existia desde o 1º dia e nunca teve porta: o token `confirm` estava em `tokens.js` e a variante nunca existiu | pack §1 · spec 02 §3 · #257 |
| Carteira-documento — linhas impressas que o tutor confirma | **na fila**, aguarda 1º gate | adendo §5 |

## Duas cercas que valem para a pasta inteira

- **Colher não é inventar.** Escrever a spec sempre revela lacuna que o gate não olhou. Toda
  decisão tomada na redação entra em seção própria, marcada, e **ainda deve um gate**. Sem isso,
  "o Paulo aprovou" vira canal de lavagem para desenho que ninguém aprovou.
- **A verdade muda de casa, não ganha uma segunda.** Quando o contrato já existe em outro doc, a
  spec de componente **move** o normativo e deixa ponteiro. Duas casas = duas verdades.
