# Spec de revisão — M3·Ponte: "Status do atendimento em tempo real"

> **Tipo:** spec de *discovery/definição* (não de build). 2026-06-29. PT-BR.
> **Para puxar em outro chat.** Audiência: agente/Paulo definindo o item antes de virar issue.
> **Objetivo deste doc:** transformar um item **novo, sem ID, sem de-risk e sem critério de saída**
> numa definição revisável → 1+ issues no GitHub sob `M3 · Ponte (V2)`.
>
> **Leitura obrigatória antes de trabalhar:** `docs/research/v2/nino-v2-scope.md` (charter V2, §4/§5/§6),
> `docs/research/nino-v1-v2-overview.md` (gate V1→V2), `docs/research/v2/nino-v2-product-redteam.md`,
> `docs/research/competitors/onepet/onepet-competitor.md` (blueprint de origem). Convenções de backlog:
> `.context/github-migration-plan.md`. Marcas de confiança: `[firme]`/`[provável]`/`[incerto]`.

## 1. O item (o que é)
**Status do atendimento em tempo real** — o tutor acompanha pelo app o andamento de um serviço na
clínica/pet shop (**banho / tosa / consulta**): ex. *aguardando → em atendimento → pronto p/ retirada*.
Mecânica **barata e querida**, replicada do **blueprint OnePet** `[firme]`, mas **invertida**: marca
**Nino única**, **tutor é dono** do vínculo (não a clínica). Fonte: `nino-v2-scope.md` §4 ("NOVO — …
**Sem ID no backlog ainda**").

## 2. Por que vive no V2 (Ponte), e não antes
- É **lado-clínica**: exige a clínica plugada (input de status vem de alguém na clínica). Logo depende
  da ponte tutor↔vet — **fora do escopo do V1** (V1 não toca em clínica). Ver `nino-v1-scope.md` §5.
- Fecha o ciclo **tutor→app→clínica** junto de vínculo/plano/recall (`nino-v2-scope.md` §1).
- **Gated:** V2 só inicia se o **gate do V1** passar (share>25% **e** D30>10% **e** sinal free→pro) **e**
  o pull B2C2B se confirmar (≥2/5 vets plugam sem incentivo). `nino-v1-v2-overview.md`. **Não construir antes.**

## 3. Lacunas (o motivo desta revisão)
O charter marca o item como existente na visão mas **cru**:
1. **Sem ID/issue** no backlog (todos os outros itens da ponte são F8–F12).
2. **Sem de-risk** — nenhum spike define como o status *entra* (quem atualiza, por qual interface).
3. **Sem critério de saída/sucesso** — não dá p/ saber quando "deu certo".
4. **Sem escopo fechado** — risco de virar agendamento/ERP (linha vermelha do charter).

## 4. Perguntas a resolver (pauta da revisão / grilling)
**A. Entrada do dado (o nó real — clínica precisa atualizar status):**
- A1. Quem muda o status e **como**? (a) painel "visão do vet" (F12) com botões de etapa; (b) app/PWA
  simples do balconista; (c) integração com PMS existente (SimplesVet/Vetus/Bling) `[incerto, evitar ERP]`;
  (d) automático impossível sem hardware. **Rec p/ debater:** (a) sobre F12, zero app novo p/ a clínica.
- A2. É **manual** (1–4 toques) ou exige integração? MVP manual evita o pântano de integração.

**B. Escopo & linhas vermelhas:**
- B1. Confirmar **fora**: agendamento/booking, fila com horário, comissão, pagamento, ERP/PMS,
  notificação ao vet. (charter §5: sem comissão, sem ERP, sem teleconsulta).
- B2. Quais serviços no MVP? Só **banho/tosa** (alto volume, status simples) ou também consulta?

**C. Valor & métrica:**
- C1. Para **quem** é o valor primário — tutor (transparência/ansiedade) ou clínica (reduz ligações "já tá pronto?")?
- C2. Como isso **puxa** a clínica (tese B2C2B)? É isca de adoção ou só retenção?
- C3. Métrica de sucesso candidata: % de atendimentos com status atualizado; redução de ligações; uso do tutor.

**D. Sequência & dependências:**
- D1. Depende de **F8** (vínculo meu-vet) e **F12** (visão do vet)? Provavelmente sim — status precisa do vínculo + uma superfície p/ a clínica atualizar.
- D2. É o **primeiro** item da ponte a testar (barato/querido) ou vem depois de F8–F12?

**E. Privacidade/LGPD:** notificação de status expõe que o pet está na clínica X — consentimento? (liga em O5).

## 5. Rascunho de escopo (proposta a validar — NÃO decidido)
- **Dentro (MVP):** estados simples por atendimento (`aguardando`→`em atendimento`→`pronto`), atualizados
  **manualmente** pela clínica sobre a página **"visão do vet" (F12)**; push nativo ao tutor a cada
  transição; só **banho/tosa** primeiro. `[proposta]`
- **Fora:** agendamento, horário/fila estimada, pagamento, comissão, integração com PMS, app dedicado da clínica.
- **Red lines herdadas:** neutralidade (sem vender/comissão), não virar ERP, push nativo (não WhatsApp como canal de núcleo).

## 6. De-risk proposto (spikes a criar, `type:spike`)
- **SP-a — Entrada de status sem ERP:** validar que a clínica consegue atualizar em ≤4 toques na página F12 (protótipo + 3 donos de clínica). Decide A1/A2.
- **SP-b — Pull/apetite:** 5 entrevistas (parte das 10 do gate V2) perguntando especificamente sobre status em tempo real — é "querido" no BR como no blueprint OnePet? `[incerto]`.

## 7. Critério de saída / sucesso (rascunho)
- **De definição (fechar este review):** item tem issue(s) no GitHub, escopo in/out fechado, métrica
  escolhida, dependências ligadas, spikes criados.
- **De produto (futuro, pós-gate):** ≥X% dos atendimentos das clínicas-piloto com status atualizado **e**
  sinal de que reduz fricção (ligações) **ou** puxa adoção da clínica. (definir X na revisão).

## 8. Onde isso aterrissa no GitHub (convenção já em uso)
- Repo `Pcfilho/nino`. Milestone **`M3 · Ponte (V2)`** (gated). Labels: `area:vet-bridge` (+ `area:viral`
  se houver loop de share do "pronto p/ retirada"), prioridade `p2`/`p3` (gated), `est:*` após dimensionar.
- **NÃO** marcar `icebox` (icebox = sem versão; este tem versão = V2/M3).
- Sugerir ID de continuidade da série F: **`F19 · Status do atendimento em tempo real`** (F8–F18 já usados).
- Spikes SP-a/SP-b → issues `type:spike` ligadas por dependência (`#` do F19).

## 9. O que o chat de revisão deve produzir (DoD deste doc)
1. Respostas às perguntas §4 (grilling com o Paulo).
2. Escopo §5 fechado (in/out + serviços do MVP).
3. **Issue `F19`** criada em `M3 · Ponte (V2)` com escopo + critério + deps.
4. **Issues de spike** SP-a/SP-b (se aprovados).
5. Atualizar `nino-v2-scope.md` §4 trocando "Sem ID no backlog ainda" pela referência ao `#` da issue.

---
**Notas de estado (2026-06-29):** backlog do Nino migrou Linear→GitHub Issues (`Pcfilho/nino`, 85 issues,
milestones M0/M1/M2/M3·Ponte/Ops; plano em `.context/github-migration-plan.md`, memória
`nino-github-migration`). Este item **ainda não tem issue**. Ver também memória `nino-product-versions`.
