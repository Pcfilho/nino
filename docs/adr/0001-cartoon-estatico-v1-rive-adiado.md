# 1. Cartoon estático no V1; Rive (companheiro animado) adiado

Data: 2026-06-27
Status: Aceito

## Contexto

A visão do Nino é um **Companheiro** vivo que evolui com o cuidado real (anti-punição). O código
do spike (`src/lib/mascot/rig-contract.ts`) aponta para o norte "um rig, muitas skins": um rig
Rive autoral por tipo de corpo (Arquétipos Nenis/Timtim/Bubu), animado por uma state machine
(`idle/happy/sleeping/remind/celebrate`), com a IA pintando só a **Skin** (cor/olhos/padrão) do
pet real sobre o rig.

Restrições reais (2026-06-27):
- O time (Paulo, solo) **ainda não domina Rive** e precisaria autorar as animações do esqueleto.
- O pipeline rig+skin por IA é complexo e ainda **não está bem definido**.
- Projeto **bootstrapped, sem capital** — geração de IA é o maior risco de custo
  (ver memória `nino-monetization-paywall`).

## Decisão

No V1, o Companheiro é um **Cartoon do Pet estático**, gerado por IA num **estilo fixo** (para
não causar estranheza/inconsistência entre imagens). A arquitetura Rive (rig + Skin animada) fica
como **norte futuro**, não no V1.

Economia de geração (cost-staging):
- Usuário **grátis**: gera só **1 cartoon herói** (o reveal/hook viral). Custo travado.
- **Set de Expressões** completo (estados/cenas que preenchem os placeholders pelo app): gerado
  **só após a assinatura** → custo alinhado à receita.
- **Paywall**: vende o day-to-day com **GIFs dos Arquétipos** pré-gerados (Nenis/Timtim/Bubu) —
  custo zero por usuário, sem gerar nada do pet do tutor.

## Consequências

- ✅ Shippa sem dependência de Rive nem de skill de animação.
- ✅ Custo de IA controlado: 1 geração por usuário grátis; o set caro só para quem paga.
- ✅ Consistência visual via estilo fixo.
- ⚠️ "Evolução" no V1 é mais leve (set estático + UI/cena), não animação reativa de verdade.
- ⚠️ Migrar para Rive depois exige rework do modelo do Companheiro (estático → rig+skin+estado).
- ➡️ Revisitar quando houver capacidade de Rive; ver glossário em `CONTEXT.md`.

## Adendo (2026-07-01) — mini-set grátis e pipeline único de qualidade

Grilling de monetização (ver `docs/product/monetization.md`) refinou a economia de geração:

- **Usuário grátis** passa a gerar, além do cartoon herói, um **Mini-set (3 expressões)** no
  signup — protege o teste de retenção A1 (sem reação visível do próprio pet, mede-se a retenção
  sem o mecanismo de retenção). Anônimo continua = 1 cartoon.
- **Pipeline único de qualidade:** herói/reveal = modelo top; set/expressões/fantasias = tier
  barato (Flash/Batch) **para todos os planos** — nunca qualidade pior no free/trial ("app mal
  feito"). Consistência herói↔set é critério do S3; custo do set por assinante é o S6.
- **Fantasias** (trajes sazonais, estilo fixo) substituem "estilos extras" como upsell — estilos
  múltiplos nos placeholders quebrariam a consistência que esta ADR protege (F14 → icebox).
