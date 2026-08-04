---
name: competitor-teardown
description: Use ao pesquisar um competidor/concorrente do Nino — teardown de app rival, benchmark de features, spike de pesquisa de mercado, ou quando um item do backlog precisa de evidência de gap vs. concorrência.
---

# Teardown de competidor (padrão canônico)

Gera dois arquivos em `docs/research/competitors/<slug>/`: **`teardown.md`** (leitura
estratégica) e **`features.md`** (mapa de features hands-on, fato observado). Modelo
validado em `competitors/flockr` e `competitors/petzillas` (spike S9, issue #94).

**Regra de ouro:** `features.md` = fato (print = evidência). `teardown.md` = interpretação
+ ação no backlog. Não misturar as duas coisas no mesmo arquivo.

## Quando usar

- Pedido de pesquisa de concorrente/app rival.
- Precisa validar ou priorizar item do backlog com evidência de mercado.
- Spike de de-risk (M0) pedindo benchmark antes de especificar uma feature.

## As 3 fontes — rodar em paralelo quando possível

### 1. Hands-on (screenshots) → `features.md`

- Screenshots reais do usuário em `.context/<slug>-screenshots/` (gitignored).
- Dispatch N agentes **Sonnet** em paralelo, ~8 imagens cada (flockr: 9 agents/63 imgs ·
  petzillas: 5 agents/40 imgs). Cada agente extrai, por tela: feature, detalhe, gate
  (free/premium), nº do print como evidência (`IMG_xxxx`).
- Consolidar seguindo `features-template.md` (mesmo diretório deste skill).

### 2. Site oficial → sitemap completo, não só a home

- Agent **fresco** (contexto isolado, modelo com janela grande) — não reusa a sessão dos
  screenshots.
- Pedir explicitamente: puxar `sitemap.xml` (ou `/sitemap`), listar todas as URLs, ler cada
  página (home, features, pricing/planos, B2B/parceiros, blog índice, sobre/empresa,
  privacidade — geralmente tem CNPJ, termos de uso).
- Extrair: proposta de valor, pricing declarado, modelo de negócio, CNPJ/CNAE (cruzar com
  econodata se o site não expuser).

### 3. Comunidade → histórico, decisões, reviews reais

- Invocar `/lean-research` para histórico da empresa, decisões de produto, imprensa
  (cobertura, funding, pivots).
- Claude Chrome nas páginas de review — App Store BR + Google Play BR: abrir o modal "ver
  todas" e ler reviews reais (não só o resumo/nota), ordenadas por relevância **e** por
  recência (a recência denuncia estagnação/churn que a nota geral esconde).
- Capturar: nota + nº avaliações por loja, elogios recorrentes (rankeados por frequência),
  dores recorrentes (rankeadas por frequência × utilidade marcada), sinais de churn
  (datas de update, respostas do dev que pararam).

## Convenção de confiança

Toda claim leva tag: `[firme]` (≥2 fontes) · `[provável]` (1 fonte boa) · `[incerto]`
(fonte fraca). Não afirmar sem marcar — é o que permite reusar o teardown sem reverificar
tudo depois.

## Síntese em `teardown.md`

Seguir `teardown-template.md` (mesmo diretório). 9 seções fixas — 0 TL;DR estratégico ·
1 Empresa & histórico · 2 Funil de onboarding · 3 Núcleo do domínio (tabela Job × Concorrente
× Nino × Delta) · 4 Modelo de negócio · 5 Reviews (elogios/dores rankeados) · 6 Aprendizados
acionáveis · 7 O que não consegui confirmar · Fontes.

## Regras

- **Cross-linkar, não duplicar.** Se já existe teardown de outro concorrente, referenciar
  1x e apontar pro arquivo novo — não repetir a análise.
- **Todo aprendizado acionável vira uma linha no backlog** (`docs/research/nino-backlog.md`
  ou o milestone/spike correspondente), com o código do item quando existir. Pesquisa sem
  link pro backlog é leitura, não input de roadmap.
- Slug da pasta = nome do app, kebab-case, minúsculo.

## Checklist

- [ ] `.context/<slug>-screenshots/` com prints reais (não mockup)
- [ ] `features.md`: headline + navegação (IA) + features por área + gap analysis (3 baldes)
- [ ] `teardown.md`: 9 seções fixas preenchidas
- [ ] Site: sitemap completo lido, não só home
- [ ] Reviews: App Store BR + Google Play BR, elogios E dores rankeados por frequência
- [ ] Toda claim com tag de confiança (`[firme]`/`[provável]`/`[incerto]`)
- [ ] Cada aprendizado acionável linkado a um item do backlog
