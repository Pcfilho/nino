# 2. Onboarding aha-first (foto→gerar→reveal antes do perfil)

Data: 2026-06-27
Status: Aceito

## Contexto

O M1 commitado (`src/screens/Onboarding/index.tsx`) tem 6 passos de perfil antes do valor:
`welcome → value → species → name → archetype → permission → /capture` e só então geração/reveal.
O aha (cartoon do pet) fica ~8 telas fundo.

Pesquisa de mercado validada (ver memória `nino-monetization-paywall` / fontes citadas na sessão):
- Conta/perfil forçado antes do valor é dos erros de ativação mais caros (Baymard: conta forçada
  = 28.3% das saídas; parede mobile = 20-60% drop).
- Aha idealmente em ~5 min; permissão deve ser pedida **no momento do valor**, não upfront.
- No V1 (cartoon estático, ver ADR 0001) o `archetype` nem é usado na geração — pré-aha é fricção.

## Decisão

Reordenar o onboarding para **aha-first**:
`welcome curto → captura da foto (guia leve) → vision + geração (loading narrativo) → REVEAL` e só
**depois** name / archetype / permissão / signup, contextualizados.

Cortes:
- **Espécie sem step**: detectada pela vision (alimenta o gerador igual/melhor que tap manual);
  confirm (chip corrigível) só se baixa confiança.
- **Nome** migra para o reveal.
- **Permissão de notificação** pedida no **1º lembrete**, não no onboarding.
- **Sem stepper** no caminho do hook; transições contínuas; loading narrativo.

## Consequências

- ✅ Aha em ~2 telas; preserva ativação e viralidade.
- ✅ Menos fricção antes do custo de geração (alinha com defesa de custo bootstrapped).
- ⚠️ Exige reescrever `STEPS`/rota do M1 e o `useOnboardingStore` (espécie passa a vir da vision).
- ⚠️ Dependência da acurácia da vision para espécie/atributos — mitigada por confirm em baixa
  confiança.
- ➡️ Detalhes de captura/loading/reveal definidos em sessão (ver `nino-hook-funnel-flow`).

---

## Emenda 2026-07-22 — o grill do onboarding v2 (#336)

Status: **Aceito** (grill Paulo × Fable, 2026-07-22; spec completa transcrita em
`docs/design/specs/spec-06-onboarding-captura.md` §9–§13).

O princípio **aha-first continua válido e não é reaberto**. O grill fechou os detalhes que este
ADR não previa, e **corrigiu um que ele previa diferente**. Registro aqui em vez de reescrever o
texto de 2026-06-27: o histórico é o que permite ver a decisão mudar.

### O que este ADR dizia diferente

- **"Nome migra para o reveal" → o nome vem DEPOIS do reveal.** A redação original permitia ler
  "durante a espera / na própria tela do reveal", e essa leitura foi **testada e recusada**: a
  imagem pode chegar no meio da digitação. Na espera vale **só tap** — interação interrompível
  sem perda. O nome é a **primeira** pergunta depois do valor entregue, e o signup vem ancorado
  nele ("quer que eu guarde o Bidu aqui com você?").

### O que o ADR não previa e agora é decisão

- **Ordem antes do valor:** welcome (sem arquétipos, #300) → **tela de prova** (exemplos
  antes/depois) → **consent LGPD em bottom sheet no CTA** → permissão nativa de câmera. O
  consent sai de dentro de `/capture`, onde era um paredão bloqueante.
- **Lei da vitrine:** os exemplos da tela de prova são **resultados médios reais, nunca
  cherry-pick, com pelo menos um vira-lata** — a vitrine calibra a expectativa contra a qual o
  reveal do usuário será julgado.
- **Compartilhar e salvar são livres, sem conta.** O print é o canal de aquisição. **O signup
  vende continuidade (Nino, carteira, Dr. Pet), nunca a custódia do arquivo.**
- **Watermark "Feito com Nino" fora da arte** e **também na imagem salva localmente** — o
  arquivo salvo circula igual ao compartilhado.
- **Review prompt condicionado:** só após **gesto de satisfação observável** (rating positivo,
  compartilhou ou salvou) e **bloqueado após rating negativo**. São 3 prompts por 365 dias,
  cegos: a ficha é escassa e não se gasta com desconhecido.
- **Rating negativo abre 2ª tentativa guiada**, em que o Nino assume o erro e pede foto melhor
  com dica específica — **fora do contador de regeração** (o erro foi nosso).
- **Entrevista pós-signup**, feita pelo Nino: confirma o que a vision já viu + idade + peso +
  vacinas, tudo pulável, terminando no plano de cuidado.
- **Cota de geração — reserva mínima para a aquisição** (decisão do Paulo, 2026-07-22): o
  **teto global fica em 25/dia** (`apps/api/src/config/env.ts:24`); a **regeração ganha teto
  próprio abaixo do global**; a **aquisição pode usar a capacidade ociosa da regeração** e a
  **regeração nunca invade a reserva da aquisição**. A assimetria é deliberada — reserva que se
  toma emprestada nos dois sentidos é o pool único com outro nome. Hoje o pool é único e quem
  regera queima o dia de quem está chegando, inclusive de quem veio pelo print. **A partição não
  eleva o gasto; muda a prioridade quando aperta.** **Valores: reserva de aquisição 15/dia ·
  teto de regeração 10/dia** (spec 06 §10.6) — em env var para dar manopla à operação, e
  qualquer outro número é mudança de produto, não ajuste de config. O teto global não sobe
  enquanto o budget cap do GCP (**#117**) não existir: ele é hoje o único freio de gasto do
  projeto.

### Reafirmado sem mudança

- **Permissão de notificação nunca no funil** — pertence ao 1º lembrete de saúde. O iOS dá um
  tiro só e ele é o canal de retenção do negócio. O grill acrescentou o corolário: **a
  degradação de cota (429) também não pede push**, e **nenhum 429 chega ao usuário como erro
  cru**.
- **Espécie sem step** (vem da vision) — e o grill achou o bloqueador: a vision já extrai
  espécie, raça, cor, olhos, orelha e pelo, e a API **descarta tudo** (#333).

### Recusas registradas (para não voltarem)

Nome durante a espera · "pode sair que te avisamos" + push na geração · câmera como primeira
tela · review prompt sempre no primeiro reveal · segurar o cartoon como refém do signup ·
"não gostou da primeira geração?" como pergunta de abertura · nomear o mascote.
**Os motivos, e a lei que barra cada uma na volta, estão na spec 06 §11** — recusa sem motivo
escrito volta em um mês com outro nome.

### Consequências novas

- ✅ O funil pode ser **longo depois do valor** (Mobbin: média 25 telas, longos convertem bem) —
  a economia de telas se paga antes do reveal, não depois.
- ⚠️ A tela de prova precisa de **assets reais e médios**, e o crédito de geração está zerado
  (429): lacuna aberta na spec 06 §12.1.
- ⚠️ A partição de cota exige env vars novas e um segundo contador na API (#335), com o
  **teto global preservado** — o contador de regeração é um sub-teto, nunca um balde somado.
- ✅ O gasto máximo diário **não muda** com a partição; o que muda é quem perde o slot quando o
  dia aperta. O aumento de teto só volta à mesa **depois** do budget cap do GCP (#117).
