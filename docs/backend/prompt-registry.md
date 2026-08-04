# Registry de system prompts

Os prompts `vision` e `portrait` são versionados em `system_prompts`. O pipeline lê a linha
ativa de cada chave e grava a versão efetiva em `generation_stage_metrics.prompt_version`.
Se não houver versão ativa ou o Postgres falhar, a geração usa imediatamente a mesma versão
embarcada no código; indisponibilidade do registry não invalida uma chamada paga.

## Seed e ativação

`pnpm api db:seed` cadastra de forma idempotente os prompts embarcados. Na primeira execução,
ativa cada versão inicial. Execuções posteriores nunca substituem uma versão já ativa.

Até existir uma UI administrativa, uma nova versão é adicionada pelo seed e ativada numa
transação SQL explícita:

```sql
BEGIN;
UPDATE system_prompts SET is_active = false, updated_at = now()
WHERE key = 'vision' AND is_active = true;
UPDATE system_prompts SET is_active = true, updated_at = now()
WHERE key = 'vision' AND version = 'vision-pet-identity-v8';
COMMIT;
```

O índice parcial `system_prompts_one_active_key_idx` impede duas versões ativas da mesma chave.
Rollback repete a transação apontando para uma versão anterior. O template `portrait` deve manter
os placeholders `{{identity}}`, `{{faithfulness}}` e `{{expression}}`, preenchidos pelo pipeline.
