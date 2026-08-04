# <Nome> — teardown (spike/issue #<n>)

Desk research + hands-on: <YYYY-MM-DD>. Alvo: **<Nome>** (<domínio>, <Razão Social>,
CNPJ <xx.xxx.xxx/xxxx-xx>, <cidade>/<UF>). Fontes: site oficial (sitemap completo), App
Store BR, Google Play BR (reviews lidas via modal, por relevância e por recência),
imprensa, registro CNPJ (econodata). Confiança por claim: `[firme]` ≥2 fontes ·
`[provável]` 1 fonte boa · `[incerto]` fonte fraca. **Hands-on executado em <data>**
(<N> screenshots do app instalado, conta nova, 1 pet): mapa completo de features em
**`features.md`** (mesmo diretório). Prints: `.context/<slug>-screenshots/`.

Complementa: <link para outro teardown de concorrente já existente, se houver — não
duplicar análise>.

## 0. TL;DR estratégico

<1 parágrafo. Uma frase de posicionamento do concorrente ("é o anti-X: ..."), seguida do
porquê ele importa pro Nino (o que ele valida, o que ele deixa aberto). Termina com
"Leitura para o Nino:" — 2-3 frases ligando direto ao canon de produto/monetização.>

## 1. Empresa & histórico

| Fato | Detalhe | Confiança |
|---|---|---|
| Razão social / CNPJ | | `[firme]` |
| Fundador(es) | | |
| CNAE | | `[firme]` |
| Tração (downloads, avaliações, usuários) | | |
| Ritmo de produto (última versão iOS/Android, cadência) | | `[firme]` |
| Suporte (canal, founder-led?) | | |

Cronologia curta (fundação → picos → estado atual — estagnado/ativo/pivotou). `[provável]`

## 2. Funil de onboarding (hands-on)

Passo a passo numerado, com evidência (print) por passo. Marcar explicitamente: onde
aparece a primeira oferta comercial (se aparecer), qual é o "aha" (utilitário vs. afetivo),
e contraste com o funil do Nino (M1/M16 etc.).

## 3. Núcleo de [domínio] — mapa vs. backlog do Nino

Detalhe completo em `features.md`. Tabela comparativa (linha por job/feature):

| Job | <Nome> | Nino (backlog) | Delta |
|---|---|---|---|
| | | | |

## 4. Modelo de negócio

- O que é grátis, o que é pago, e por quê (declarado no FAQ/site vs. observado no app).
- Trilhos de receita além de assinatura (marketplace, ads, parcerias, plano de saúde etc.).
- Onde o gate aparece (onboarding? uso? feature específica?) — citar evidência de review
  se houver reclamação de paywall agressivo.
- Leitura: onde isso valida ou contradiz `docs/product/monetization.md`.

## 5. Reviews — elogios e dores (App Store BR + Google Play BR)

Números: iOS `<nota>★ / <n> avaliações` · Play `<nota>★ / <n> avaliações / <n> downloads`.
`[firme]`

**Elogios recorrentes (por frequência):**
1.
2.

**Dores recorrentes (rankeadas por frequência × utilidade marcada):**
1. <dor> — <review + data + nº "útil" se disponível>
2.

**Sinal de churn/estagnação:** <datas de update paradas, respostas do dev que rarearam,
etc.> `[provável]`

## 6. Aprendizados acionáveis para o backlog do Nino

Cada aprendizado: achado → ação concreta, com o código do item do backlog quando existir.
Mínimo 3, ideal 5.

1. **<achado> (copiar/evitar/atacar/diferenciar — escolher o verbo).**
   <evidência>. Ação: <o que muda no backlog, código do milestone/spike>.
2.
3.

**Bônus / anti-roadmap:** o que o concorrente tem e o Nino deve continuar ignorando de
propósito (com o porquê — geralmente aponta pro canon de posicionamento/monetização).

## 7. O que não consegui confirmar

Lista honesta de lacunas — o que ficou sem evidência e por quê (paywall bloqueou, feature
não capturada nos prints, número não é público etc.).

## Fontes

- Site (sitemap completo): <domínio> — listar todas as páginas lidas
- App Store BR: <link> (+ `?see-all=reviews`)
- Google Play BR: <link> (reviews lidas via modal)
- Registro: econodata (CNPJ)
- Imprensa: <fontes>
- Hands-on: `<N>` prints em `.context/<slug>-screenshots/` → `features.md`
