# Spec 12 — Saúde: de menu a dashboard (status semântico)

> Frida (Design Director) · 2026-07-21 · Spec sob demanda (pós-fila), despacho do Maestro
> sobre o gap S7 do Direction Pack §2 (contêiner duplo no hub: pill outline DENTRO de card
> branco, 5x, sem ícone nem status — `.context/tour-build7/02-saude.png`; código atual em
> `apps/mobile/src/screens/HealthHub/index.tsx`, Card>Button 5x). Referências: protótipo s7
> (padrão ícone-tile dos cards de tarefa), spec 02 (semântica teal/âmbar; `destructive` só
> para erro de sistema), spec 03 (vazio como convite/boa notícia), ADR 0007, spec 09
> (dark), #247 (back "(tabs)" — bug **aberto**, esta spec resolve o próprio caso; ver §6).
> Gate final: screenshot do Paulo.
>
> **Cerca de despacho: spec para issue FUTURA** — nenhum builder em voo muda de rumo por
> ela; entra no grooming do Maestro como issue própria.
>
> **Emenda 2026-07-21 (retrofit pós-#280):** mesma auditoria da spec 11 — o §2 vira
> **normativo** e quatro itens sobem da prosa para o §9, sendo um deles o `headerBackTitle`
> (#247) — que na revisão do Sherlock virou **requisito positivo**, porque não existe
> correção a herdar: a issue está aberta e o app não tem a propriedade em lugar nenhum.
> Critério escrito como guarda de algo inexistente nasce satisfeito por vacuidade, e a tela
> sairia com o back "(tabs)" de qualquer jeito. Esta spec já era a mais apertada da fila: o §2
> estava quase todo refletido no critério 1. Nenhuma decisão de desenho mudou.

## 1. Princípio — o hub responde antes do toque

O hub hoje é um menu que não responde nada: cinco molduras vazias que obrigam o tutor a
entrar em 5 telas para saber se está tudo bem. Vira **dashboard**: cada seção é um card
achatado com ícone-tile + título + **linha de status semântica** — a resposta na cara.
Glanceable: "está tudo em dia?" se responde sem nenhuma navegação.

## 2. Anatomia do card de seção (mata o contêiner duplo)

> **NORMATIVO** — bloco e tabela são requisito, não ilustração (lei do pack pós-#280).

```
[card branco radius 22 borderCurve continuous, pressável INTEIRO (1 alvo por seção)]
  [ícone-tile 46pt, radius 14, fundo suave + SF Symbol colorido]
  [coluna: título 17 Quicksand grafite · status 12 Nunito (cor semântica §3)]
  [chevron disclosure `ink-mute`]
```

Sem pill outline interna, sem `Button` dentro de `Card` — o card É o botão. `testID`s
atuais (`health-hub-*`) preservados.

Tiles — tokens existentes, **zero token novo**. As cores marcam FAMÍLIAS (preventivo =
menta, rotina = pêssego, arquivo = neutro), não 5 cores arbitrárias — um acento + tints,
regra do "app limpo":

| Seção | SF Symbol | Tile (fundo) | Ícone |
|---|---|---|---|
| Carteira de vacinação | `syringe.fill` | `mint-soft` | `confirm` |
| Medicações | `pills.fill` | `peach-soft` | `primary` |
| Curva de peso | `scalemass.fill` | `mint-glow-end` | `sage-ink` |
| Alimentação | `fork.knife` | `peach-soft` | `primary` |
| Histórico médico | `folder.fill` | `muted` | `ink-soft` |

## 3. A linha de status — semântica, precedência e copy

Precedência por seção (uma linha só, o estado mais importante vence):
**pendência** → **em dia** → **fato neutro** → **vazio-convite**.

Cores: pendência = `primary` (pêssego forte — o âmbar gentil da spec 02 §5; **nunca**
`destructive`, que é de erro de sistema) · em dia = `sage-ink` com dot `mint` · neutro e
vazio = `ink-soft`. Dot semântico 6pt precede o texto só em pendência (`primary`) e em
dia (`mint`); neutro/vazio sem dot.

| Seção | Estado | Copy (exemplos, i18n com {nome}) |
|---|---|---|
| Vacinas | pendência | "V10 vence em 5 dias" |
| | em dia | "4 vacinas · em dia" |
| | vazio | "Registre a primeira vacina" |
| Medicações | pendência | "Dose das 18:00 esperando" |
| | ativa em dia | "2 ativas · próxima às 18:00" |
| | vazio | "Nenhum remédio ativo 🌿" |
| Peso | fato | "4,2 kg · há 3 dias" |
| | vazio | "Registre o primeiro peso" |
| Alimentação | ativo | "Plano ativo · 2 refeições/dia" |
| | vazio | "Monte a rotina do {nome}" |
| Histórico | fato | "Última consulta em mai/2026" |
| | vazio | "Consultas e exames num só lugar" |

Regras duras (ADR 0007 aplicado a dashboard):
- Copy do status é **fato pet-cêntrico**, nunca julgamento: "4,2 kg · há 3 meses" ✔ (o
  dado envelhecido já convida sozinho) · "Você não pesa o {nome} há 3 meses" ❌. Sem
  threshold de "nagging" para dado velho — mostrar a idade do fato É a saliência honesta.
- Vazio de medicação é **boa notícia** ("Nenhum remédio ativo 🌿" — espelho da spec 03);
  nenhum vazio usa "Nenhum registro ainda".
- Pendência nunca vermelha; em dia nunca laranja.

## 4. Hierarquia da tela

- **Zero CTA laranja no hub** — tela de navegação pura (a regra S1 "1 laranja por tela,
  máx" admite zero; as ações de criar vivem nas subseções).
- Header nativo large title "Saúde" mantido. A subtitle atual ("Vacina, medicação, peso e
  dieta — tudo num só lugar.") **sai**: com status nas linhas, o hub não precisa mais se
  explicar — a explicação virou informação.
- **Sem selo-resumo geral no topo** (decisão): o resumo do dia mora na Hoje (spec 11);
  duplicá-lo aqui criaria dois lugares dizendo "tudo em dia" com regras sutilmente
  diferentes. Candidato a v1.1 se o uso mostrar necessidade.

## 5. Dados (nota de implementação, não desenho)

- Status deriváveis das queries existentes por seção (React Query) — **sem endpoint novo
  obrigatório**. Se o custo de 5 queries no focus incomodar, um agregado
  `/health/summary` é otimização FUTURA de backend (fora desta spec).
- Loading: título + tile renderizam imediatamente; o status entra como **shimmer de 1
  linha** (nunca spinner — regra do pack §1). Erro de fetch: status omitido (o card segue
  navegável), sem mensagem de erro no hub.

## 6. A11y e detalhes nativos

- Card inteiro = 1 alvo: `accessibilityRole="button"`, label composto
  ("Carteira de vacinação, 4 vacinas, em dia").
- Dot semântico é decorativo para o VoiceOver (a informação já está no texto).
- Back label das subseções: **esta tela define `headerBackTitle` explícito** ("Saúde") em cada
  subseção — **requisito positivo, não guarda de regressão.** *(Correção pós-review do
  Sherlock: a redação anterior dizia "herda a correção do #247/S6", e isso é factualmente
  falso — a **#247 está aberta** e `headerBackTitle` não aparece em nenhum arquivo do app. Não
  há de onde herdar nem de onde regredir; escrito como guarda, o critério nasceria satisfeito
  por vacuidade e a tela sairia com o back "(tabs)".)* **Dependência declarada:** se a #247
  fechar antes desta tela, o padrão vem de lá e esta linha só confere; se não, a implementação
  desta spec resolve o próprio caso.
- Haptic: nenhum (navegação — regra do pack §1).
- Sem glass: os cards do hub são conteúdo, não chrome (mapa §4 do pack).

## 7. Dark (herda spec 09)

Cards → `night-card`, título `night-ink`, status neutro/vazio `night-ink-soft`; tiles
viram tints alpha (~0.14) dos mesmos matizes sobre `night-card` (técnica §3 da spec 09);
acentos mantêm hex. Atenção: "em dia" em dark troca `sage-ink` (calibrado para light) por
`mint`/`sage` claros — AA conferido no shot. Dark = shot ADICIONAL no gate quando a tela
implementar o modo.

## 8. Cercas

- **Issue futura** — nenhum builder atual muda de rumo (cerca do despacho).
- Só o HUB: subseções (listas, empty states, forms) têm donos próprios (spec 03 e specs
  de tela) — intocadas.
- Sem token novo; hex fora das tabelas §2/§3 volta para mim antes de entrar.

## 9. Critérios de aceite

- [ ] Contêiner duplo eliminado: 5 cards achatados (tile + título + status + chevron),
      card inteiro pressável, `testID`s preservados.
- [ ] Status semântico com precedência §3 e copy da tabela (i18n, interpolação) — nenhum
      vazio com "Nenhum registro ainda".
- [ ] Cores: pendência `primary`, em dia `mint`/`sage-ink`, neutro/vazio `ink-soft`;
      zero vermelho, zero CTA laranja na tela.
- [ ] **A tabela de tiles do §2 sai exatamente como está**: SF Symbol, fundo e cor de ícone
      por seção (`syringe.fill`/`mint-soft`/`confirm` · `pills.fill`/`peach-soft`/`primary` ·
      `scalemass.fill`/`mint-glow-end`/`sage-ink` · `fork.knife`/`peach-soft`/`primary` ·
      `folder.fill`/`muted`/`ink-soft`). As cores marcam **famílias** (preventivo/rotina/
      arquivo), não decoram cinco seções — trocar uma quebra a leitura das outras. Tile 46pt
      radius 14; card radius 22 `borderCurve: continuous`.
- [ ] **Sem selo-resumo geral no topo** (§4) — "tudo em dia" mora na Hoje (spec 11); dois
      lugares dizendo o mesmo com regras sutilmente diferentes é pior que um só.
- [ ] **Zero glass**: os cards do hub são conteúdo, não chrome (§6).
- [ ] **Cada subseção desta tela DEFINE `headerBackTitle` explícito** (§6) — verificação:
      `headerBackTitle` aparece no código das rotas de subseção **e** o shot do back mostra
      "Saúde", nunca "(tabs)". *Requisito positivo: hoje o app não tem `headerBackTitle` em
      arquivo nenhum e a #247 está aberta — não existe correção a herdar.*
- [ ] Subtitle removida; shimmer de 1 linha no status durante load; erro de fetch não
      quebra a navegação.
- [ ] A11y: 1 alvo por card, labels compostos, dot decorativo.
- [ ] Dark §7 como shot adicional quando houver (AA do "em dia" conferido).
- [ ] Screenshot do hub com mix de estados (pendência + em dia + vazio na mesma tela)
      para o gate do Paulo.
