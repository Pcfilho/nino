# POC — Foto → Cartoon do pet (VisionCamera → Nano Banana + Recraft)

> Data: 2026-06-18 · Spike de viabilidade. Junta os spikes **S2** (pipeline assíncrono, já
> scaffoldado), **S3** (likeness Nano Banana Pro) e **S5** (estilo "Nino" no Recraft) num loop
> end-to-end mínimo. Fonte de produto: `docs/research/petshop-vet-crm.md` §IV.

## 1. Objetivo e critério de sucesso

Provar o loop **tirar foto (VisionCamera) → API → cartoon do pet de volta**, rodando de verdade
num device, e **medir consistência** (a espinha dorsal, porque o cartoon depois vira skin + rig
Rive estilo Duolingo).

**Sucesso** = abrir a tela, fotografar um pet e ver, em ~10–30s, um cartoon "estilo Nino" que:
- **(a)** preserva raça/marcas/cor (**likeness** — risco nº1 do brief, o erro do Lensa), e
- **(b)** sai no **mesmo estilo/enquadramento** entre pets diferentes (**consistência**).

Não é objetivo: UX rica, performance, persistência durável, QC automático, rig Rive.

## 2. Decisões travadas (definidas com o usuário)

| Tema | Decisão | Nota |
|---|---|---|
| Câmera | **`react-native-vision-camera` (Margelo)** | Usuário quer avaliar a lib. Exige dev build (não Expo Go). |
| Geração | **Nano Banana Pro + Recraft** | Nano Banana = likeness; Recraft = estilo. |
| Origem do estilo | **Style pronto da biblioteca do Recraft** | Não treina style custom agora (não há arte "estilo Nino" ainda). |
| Chaves | `ANTHROPIC_API_KEY`, `GOOGLE_API_KEY`, `RECRAFT_API_KEY` no `.env` | Já adicionadas pelo usuário. `.env`/`.env*.local` gitignored. |
| Resultado | **`data:image/png;base64`** | Sem storage/upload na POC (MVP usa Supabase Storage). |
| Worker | **Fire-and-forget no `enqueue`** | Dev server (Node) processa em background; client faz poll. |

## 3. Estado atual do repo (o que já existe e será reusado)

Backend do pipeline assíncrono (spike S2) já scaffoldado em `src/server/modules/generation/`:

- `generation.routes.ts` → `POST /api/generation` (enqueue, 202 + jobId) · `GET /api/generation?id=`
  (poll) · `POST /api/generation/tick` (worker manual).
- `generation.service.ts` → `enqueue` / `get` / `processNext`; hoje plugado em `StubGenerator` +
  `InMemoryJobStore`.
- `generation.vision.ts` → `extractPetSchema(photoBase64)`: foto → `petSchema` via Claude
  (`claude-sonnet-4-6`). **Já funciona** com `ANTHROPIC_API_KEY`.
- `generation.portrait.ts` → `PipelineGenerator` (visão→schema→`renderPortrait`). **`renderPortrait`
  hoje dá `throw`** (é o S3 a implementar).
- `generation.schema.ts` → `generateRequestSchema` (`photo`, `style`, `petId?`), `petSchema`,
  `GenerationJob`, `GenerationResult` (`portraitUrl`, `schema?`).
- `app.json`: `web.output: "server"` ✓, `newArchEnabled: true` ✓, `expo-dev-client` ✓.

Lado client: **não existe nada** (sem lib de câmera, sem tela; só `src/screens/Onboarding`).

## 4. Arquitetura do fluxo

```
APP (dev build, device)                       SERVIDOR (Expo API route + src/server)
┌─────────────────────────┐                   ┌────────────────────────────────────────┐
│ Tela PetCartoon          │                   │ POST /api/generation                     │
│ • VisionCamera + overlay │ ──foto base64──▶  │  → enqueue (202 + jobId)                 │
│ • takePhoto()            │                   │  → dispara processNext() (fire-and-forget)│
│ • POST + poll (RQuery)   │ ◀──jobId──        │                                          │
│ • mostra <Image>         │                   │ Worker (processNext → PipelineGenerator):│
└─────────────────────────┘                   │  1. Claude visão → petSchema  (existe)   │
        │  poll GET /api/generation?id=        │  2. Recraft → ref "estilo Nino" (1x cache)│
        └────────────────────────────────────▶│  3. Nano Banana Pro(foto+ref+schema)     │
                                               │     → cartoon (base64)                   │
        ◀── { status:'done', portraitUrl } ────│  → portraitUrl = data:image/png;base64   │
                                               └────────────────────────────────────────┘
```

Por pet, em runtime, rodam **Claude + Nano Banana**. O **Recraft roda 1x** (memoizado) pra mintar a
imagem-âncora do estilo. Em produção o disparo do worker vira fila/cron (não fire-and-forget) e o
resultado vira URL assinada de storage.

## 5. Unidades / componentes (interfaces)

### 5.1 Server — libs novas em `src/server/lib/`
- **`gemini.ts`** → `geminiImage()` cliente do Google AI (Nano Banana Pro = Gemini 3 Pro Image).
  - `generatePortrait({ photoBase64, styleRefBase64, prompt }): Promise<string /* base64 png */>`.
  - Usa `GOOGLE_API_KEY` via `serverEnv`. **Model id a confirmar** nos docs atuais do Google AI
    (candidato `gemini-3-pro-image-*` — validar ANTES de codar; ver §10).
- **`recraft.ts`** → `recraftStyleReference(): Promise<string /* base64 */>`.
  - Chama o Recraft (REST, via `fetch`) com um **style pronto** fixo + prompt genérico "estilo Nino"
    → devolve 1 imagem-âncora. Usa `RECRAFT_API_KEY`. **Memoizado em módulo** (cache de processo) —
    custo pago 1x. Style id/endpoint exato a confirmar nos docs do Recraft (ver §10).

### 5.2 Server — `generation.portrait.ts` (implementar `renderPortrait`)
```
renderPortrait(req, schema):
  styleRef = await recraftStyleReference()          // memoizado
  prompt   = buildPortraitPrompt(schema)            // §7
  png64    = await geminiImage.generatePortrait({ photoBase64: strip(req.photo), styleRefBase64: styleRef, prompt })
  return `data:image/png;base64,${png64}`
```
`GenerationResult.portraitUrl` passa a ser um data-url.

### 5.3 Server — `generation.service.ts` (2 trocas)
1. Instância default: `StubGenerator` → **`PipelineGenerator`**.
2. `enqueue`: após `store.create(job)`, disparar `processNext()` **sem await** (fire-and-forget)
   — referência direta à função do serviço, não via `this` (a factory retorna objeto literal).
   Comentar que em produção isso é fila/cron. Mantém a resposta 202 imediata.

### 5.4 Client — `src/screens/PetCartoon/`
- `index.tsx`: máquina de estados simples — `permission → camera → uploading → polling → result|error`.
- `components/CameraOverlay.tsx`: moldura estática ("encaixe o focinho aqui", máscara ≥50% opacidade).
- `hooks/useGenerateCartoon.ts`: React Query — `mutate(photoBase64)` faz POST, depois `useQuery` com
  `refetchInterval` polla `GET ?id=` até `status==='done'|'failed'`. Expõe `{ state, portraitUrl, error, retry }`.
- Captura: VisionCamera `takePhoto()` → caminho do arquivo → `expo-file-system` lê base64 →
  `data:image/jpeg;base64,...` → envia.
- Rota: `src/app/petcartoon.tsx` (ou similar) renderiza a tela. Link/entrada temporário pra POC.
- Regras da casa: texto via `t()` (chaves em `src/i18n/resources.ts`), `track()` nos eventos
  (`cartoon_capture`, `cartoon_result`, `cartoon_error`), `testID` kebab-case, cores só dos tokens.

## 6. Setup nativo (VisionCamera)
- `pnpm add react-native-vision-camera`.
- `app.json` plugins: adicionar `["react-native-vision-camera", { "cameraPermissionText": "..." }]`.
- Dev build: `pnpm expo prebuild` + `expo run:ios --device` (device físico) ou `run:android`
  (emulador tem câmera virtual). Server das API routes via `expo start`.
- **Simulador iOS tem câmera fake** → testar em device físico ou Android.

## 7. Prompts de consistência (a espinha dorsal)

Consistência = **fixar tudo que não é a identidade do pet**. Quatro alavancas:

1. **Descritor de estilo fixo** (constante no server, ancorado no tema "Aconchego Morno"):
   *ilustração cartoon 2D, pastel e aconchegante; traço limpo e arredondado; olhos grandes
   expressivos; paleta papel `#FBF7F2` / pêssego `#F5B895` / menta `#7FC8B8` / sálvia `#A8C3A0` /
   grafite `#3E3A36`; sombra suave; fundo neutro liso.*
2. **Imagem de referência de estilo fixa** (âncora do Recraft) anexada em **toda** chamada.
3. **Enquadramento canônico fixo:** busto 3/4, pet centralizado, olhando pra câmera, mesma luz,
   fundo neutro. (Crucial: o output vira skin/rig → o pose precisa ser sempre o mesmo.)
4. **Schema-driven (anti-Lensa):** injetar o `petSchema` e mandar respeitar as marcas observadas.

**`buildPortraitPrompt(schema)` (pseudo, entrada do Nano Banana = [foto, ref-estilo] + texto):**
```
Desenhe O PET DA IMAGEM 1 no ESTILO DA IMAGEM 2.
Preserve fielmente: raça {breedGuess}, cor base {baseColor}, padrão {pattern},
marcas {markings: "desc @ location"}, olhos {eyeColor}, orelhas {earType}.
Enquadramento: busto 3/4, centralizado, olhando pra câmera, fundo neutro liso.
Um único animal. Anatomia plausível, sem membros extras, sem texto/marca d'água.
NÃO fotorrealista — ilustração cartoon pastel "estilo Nino".
```
+ params fixos: mesmo aspect ratio; se o modelo suportar, seed/temperatura baixa p/ reprodutibilidade.

A POC deixa o prompt + saída visíveis pra inspeção manual (olhar 5–10 saídas e julgar consistência).
**Fallback documentado (não construir agora):** se o Nano Banana não aderir à ref de estilo, fazer
um passe de *stylize* no Recraft (image-to-image, style fixo) depois do Nano Banana.

## 8. Escopo

**Entra:** VisionCamera + overlay estático · captura→base64 · fluxo async real (fire-and-forget +
poll) · `renderPortrait` (Nano Banana) · ref de estilo via Recraft (memoizado) · prompts de
consistência · render do resultado · `t()`/`track()`/`testID`/tokens.

**NÃO entra (YAGNI):** checagem de nitidez/luz (fast-opencv, M2) · frame processor / ML em tempo
real · storage/upload (data-url basta) · QC anti-monstro automático (M16) · rig Rive (S4) ·
persistência durável (fica `InMemoryJobStore`) · retry automático · design rico · style Recraft
custom (S5).

## 9. Riscos que a POC vai ensinar
- **Likeness** segura no estilo cartoon? (risco nº1 do brief)
- **Consistência** entre pets com estilo+pose pinados?
- **Latência e custo** reais (~US$0,13/img Nano Banana + tokens de visão).
- O **style-reference** do Recraft de fato ancora o Nano Banana? (senão → fallback stylize)

## 10. A confirmar ANTES de codar (riscos de integração)
1. **Model id do Nano Banana Pro** e formato da API de geração de imagem do Google AI (input
   multi-imagem foto + style-ref). Validar nos docs atuais (context7 / Google AI). O TODO em
   `generation.portrait.ts` já avisa.
2. **Recraft:** endpoint de geração, como referenciar um **style pronto** da biblioteca, e como ele
   devolve a imagem (URL vs base64). Validar nos docs do Recraft.
3. **VisionCamera 4.x** com Expo 56 / RN 0.85 / nova arquitetura — versão compatível e API de
   `takePhoto()` atual.

## 11. Sua pergunta #1 — quando o VisionCamera "ganha o salário"
Nesta POC ele entrega só a superfície de câmera + `takePhoto()` (equivalente a `expo-camera`). O
diferencial dele — **frame processors / ML em tempo real** — só vale quando você quiser **guiar o
enquadramento ao vivo** (auto-detectar que o pet está centralizado/nítido antes do clique). Isso
exige um modelo (ex.: COCO TFLite `cat`/`dog` bbox, frágil; ou custom Oxford-IIIT Pets, esforço
alto) e é **v2 — não há detector de focinho de pet pronto** (brief §IV.5).
