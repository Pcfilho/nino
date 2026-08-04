# Observabilidade da geração

`generation_stage_metrics` é append-only e a fonte durável de custo, latência, modelo, versão de
prompt e falha por execução de estágio. `generation_jobs.total_cost_usd` é atualizado na mesma
transação de cada métrica. Ratings por expressão ficam em `generation_ratings`.
PostHog recebe somente eventos do funil, correlacionados por `anon_session_id`; nunca é fonte de custo.

## QC e retries pagos

Antes de `done`, o servidor valida o schema de visão, dimensões mínimas e alpha útil de cada
cutout. Uma falha permite um único retry após `GENERATION_QC_RETRY_BACKOFF_MS`. A reserva acontece
antes da nova chamada paga, sob o mesmo advisory lock do cap global: single soma 1 unidade e set
soma 5. Se não houver orçamento, nenhuma chamada é feita. Motivos terminais são rótulos fixos e
sanitizados: `qc_invalid_schema`, `qc_empty_image`, `qc_invalid_dimensions`, `qc_missing_alpha` e
`qc_retry_budget_exhausted`.

`cost_kind` distingue custo `actual` de `estimated`; `pricing_version` impede comparar valores sem
saber qual tabela os produziu. Vision usa os tokens reportados pelo Gemini e a tabela input/output;
imagem e cutout usam preço por tentativa iniciada. Como o contador avança antes da request, uma
falha de rede que não alcançou o provedor também entra na estimativa: esses valores são um teto
conservador, não uma reconciliação exata com a fatura. Quando o
provedor não devolve usage, o fallback fica explicitamente `estimated`. Os preços são configuráveis
por env. Defaults consultados em 2026-07-19: imagem Pro 1K/2K custa US$ 0,134 e Flash Image custa
US$ 0,039; vision e cutout continuam conservadores até haver reconciliação com a fatura.
Fonte: https://ai.google.dev/gemini-api/docs/pricing (consulta em 2026-07-19).

Consulta do teste (#35):

```sql
WITH costs AS (
  SELECT job_id, SUM(cost_usd) AS total_cost_usd
  FROM generation_stage_metrics
  GROUP BY job_id
)
SELECT AVG(costs.total_cost_usd) AS average_cost_usd
FROM generation_jobs
LEFT JOIN costs ON costs.job_id = generation_jobs.id
WHERE generation_jobs.status = 'done';
```

A taxa de likeness usa `generation_ratings.verdict`: `legal` conta como 1 e `ruim` como 0.

Contratos dos eventos vindos do app:

- `POST /generation/:id/rating`: `{ "anonSessionId": "...", "expression": "heroi", "verdict": "legal", "tags": [] }`.
- `POST /generation/:id/events`: `{ "anonSessionId": "...", "event": "set_viewed" | "shared" }`.

Ambos exigem App Check, conferem se o job pertence à sessão anônima informada e aceitam rajadas
de até 20 requests/min por sessão, separadas do limite conservador do enqueue pago.

## Dono de cada evento

- Cliente: `photo_uploaded`, `set_viewed`, `shared`.
- Servidor: `generation_started`, `generation_completed`, `generation_failed`, `rating_submitted`.

O cliente não deve emitir `rating_submitted`; o servidor emite depois da gravação. Todos usam
`anon_session_id` como propriedade de correlação no PostHog.
