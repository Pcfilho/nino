# 6. Manter @google/genai (sem a camada Vercel AI SDK)

Data: 2026-06-28
Status: Aceito

## Contexto

A stack proposta tinha o **Vercel AI SDK** (provider Gemini). Investigação durante o grilling:

- O app usa **um provedor só** (Gemini) e está casado com GCP/Gemini por coerência (eixo 10).
  Multi-provedor é especulativo na v1.
- O código de geração já está **tunado** no `@google/genai` (prompt v7, ordem das imagens
  IMAGE 1/IMAGE 2, fallback de `aspectRatio`, gotchas de billing do Nano Banana Pro). O Claude
  (`@anthropic-ai/sdk`) era boilerplate morto.
- O Vercel AI SDK **consegue** o pipeline (incl. Nano Banana multi-imagem via `generateText` +
  `files`), mas é uma **camada por cima** do SDK do provedor: resolve problemas que o Nino **não
  tem** (troca de provedor, API unificada) ao custo de +1 dep, +1 abstração e **lag de feature**
  (capacidade nova do Gemini chega primeiro no `@google/genai`).
- Custo de API é idêntico (mesma chave, mesmos tokens). O AI SDK é lib grátis; não confundir com o
  **Vercel AI Gateway** (produto pago), que não seria usado.

## Decisão

Manter **`@google/genai`** em todos os usos de IA (visão, geração, chat), **atrás de ports**
(`LlmPort`/`ImageGenPort`/`CutoutPort`/`ChatPort`). Chat Dr Pet = streaming + function-calling do
próprio genai. Telemetria (Langfuse) ligada **manualmente** em volta das chamadas. O Vercel AI SDK
fica como **opção futura**, com gatilho concreto: **ir multi-provedor** ou precisar do ecossistema de
eval dele. A troca, se vier, é por adapter (1 arquivo), graças aos ports.

## Consequências

- ✅ Acesso imediato e sem-lag às features do Gemini; preserva o tuning do POC.
- ✅ Sem acoplar uma camada que não se paga p/ 1 provedor.
- ⚠️ Telemetria/observability na mão (sem os hooks built-in do AI SDK).
- ⚠️ Sem provider-swap de 1 linha — mas os ports dão o caminho de migração.

## Rejeitado

- **Vercel AI SDK em tudo:** reescreve código tunado p/ ganhos de baixo valor com 1 provedor.
- **Híbrido (genai geração + AI SDK chat):** 2 bibliotecas/modelos mentais no mesmo codebase.

## Atualização (2026-06-28, lean-research)

Re-validado contra **AI SDK 6** (dez/2025): mais capaz (agents first-class, generate unificado,
image-editing com imagem de referência, DevTools, MCP), mas a razão segue (1 provedor, código tunado,
lag de feature). Reforço novo: **AI SDK 6 usa o Vercel AI Gateway por default** (acoplamento de
plataforma) salvo uso de provider direto — mais um motivo p/ manter `@google/genai`. Gatilho de
reavaliação inalterado: ir multi-provedor.

Nota Gemini (ADR-adjacente): flash tier do POC (`gemini-2.5-flash-image`) tem sucessor **`Gemini 3.1
Flash Image` (Nano Banana 2)** — mais barato; usar nos estados derivados. Reveal segue Gemini 3 Pro
Image (GA jun/2026).
