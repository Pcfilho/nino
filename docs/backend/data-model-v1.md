# Modelo de dados — Nino v1 (backend)

> Rascunho do grilling de stack. Convenções: **ID = uuidv7** (mintável no client), `timestamptz`
> em tudo (`created_at`/`updated_at`), **soft-delete** via `deleted_at` nas tabelas de dado do
> usuário (filtrado por default no repositório; vira tombstone do sync offline — eixo 13).
> Posse do pet = **N:N** via `pet_members` (sem `owner_id`). Authz = "é membro do pet?".

## v1 — núcleo do tutor

```mermaid
erDiagram
    users ||--o{ pet_members : "é membro de"
    pets  ||--o{ pet_members : "tem"

    pets  ||--o{ vaccinations    : "carteira"
    pets  ||--o{ medications     : "carteira"
    medications ||--o{ medication_doses : "agenda + confirma"
    pets  ||--o{ weight_entries  : "carteira"
    pets  ||--o{ diet_plans      : "carteira"

    pets  ||--o{ pet_assets      : "cartoon / estados"
    pets  ||--o{ generation_jobs : "gera"
    pets  ||--|| companion_state : "mascote Nino"

    users ||--o{ chat_threads    : "abre"
    pets  ||--o{ chat_threads    : "sobre"
    chat_threads ||--o{ chat_messages : "contém"

    users ||--o| subscription    : "entitlement (cache RevenueCat)"

    users {
        uuid   id PK
        text   email UK
        text   name
        text   avatar_url
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    pets {
        uuid   id PK
        text   name
        enum   species "dog | cat"
        text   breed
        date   birthdate
        boolean birthdate_is_estimated "idade aproximada → data estimada (PRD M5)"
        enum   sex "male | female | unknown"
        boolean neutered "castrado (null = não sei)"
        text   photo_url "foto original (referência)"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    pet_members {
        uuid   pet_id PK, FK
        uuid   user_id PK, FK
        enum   role "owner (v1) | caretaker/clinic (futuro)"
        timestamptz created_at
    }

    vaccinations {
        uuid   id PK
        uuid   pet_id FK
        text   name "tipo/vacina"
        date   given_at
        date   next_due_at
        text   notes
        uuid   created_by FK "user"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    medications {
        uuid   id PK
        uuid   pet_id FK
        text   name
        text   dosage
        jsonb  schedule "freq/horários"
        date   starts_at
        date   ends_at
        boolean active
        uuid   created_by FK
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    medication_doses {
        uuid   id PK
        uuid   medication_id FK
        timestamptz scheduled_at
        timestamptz confirmed_at
        enum   status "pending | taken | missed | skipped"
        uuid   confirmed_by FK "user"
        timestamptz created_at
    }

    weight_entries {
        uuid   id PK
        uuid   pet_id FK
        numeric weight_kg
        date   measured_at
        text   notes
        uuid   created_by FK
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    diet_plans {
        uuid   id PK
        uuid   pet_id FK
        text   food
        numeric daily_amount_g
        int    meals_per_day
        text   notes
        boolean active "1 ativo por pet"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    pet_assets {
        uuid   id PK
        uuid   pet_id FK
        enum   kind "cartoon | state | fantasia"
        text   url
        uuid   generation_job_id FK
        uuid   generated_by FK "user"
        timestamptz created_at
    }

    generation_jobs {
        uuid   id PK
        uuid   pet_id FK "NULLABLE — aha-first gera antes do pet"
        uuid   requested_by FK "NULLABLE — anônimo pré-signup"
        text   anon_session_id "liga o job ao device antes do signup"
        enum   status "queued | processing | done | failed"
        enum   job_type "hero | expression_set | fantasia" "estilo é FIXO (ADR 0001) — não há coluna de estilo"
        text   input_photo_ref "storage key"
        jsonb  result "portrait_url, bust_url, pet schema (visão)"
        text   error
        timestamptz created_at
        timestamptz updated_at
    }

    companion_state {
        uuid   pet_id PK, FK "1:1 com pet"
        int    level
        int    xp
        text   mood
        timestamptz updated_at
    }

    chat_threads {
        uuid   id PK
        uuid   user_id FK
        uuid   pet_id FK
        enum   visibility "private (default) | shared"
        timestamptz created_at
        timestamptz updated_at
    }

    chat_messages {
        uuid   id PK
        uuid   thread_id FK
        enum   role "user | assistant"
        text   content
        jsonb  meta "tokens, custo, modelo"
        timestamptz created_at
    }

    subscription {
        uuid   user_id PK, FK
        text   entitlement "pro"
        enum   status "active | expired | grace"
        timestamptz expires_at
        text   rc_customer_id
        timestamptz updated_at
    }
```

### Decisões embutidas no modelo
- **Sem coluna `style`** em `generation_jobs`: o estilo é **fixo** (ADR 0001). O que varia é o
  **`job_type`** (`hero` = cartoon/reveal · `expression_set` = mini-set/set · `fantasia` = traje
  sazonal — `docs/product/monetization.md`). ⚠️ o código atual ainda tem `style` (schema +
  `@nino/shared` com default `pixar`) — alinhar quando tocar M3/M16.
- **`generation_jobs.pet_id` e `requested_by` são NULLABLE** + `anon_session_id`. O funil aha-first
  (foto→gerar→reveal→signup) gera **antes** de existir user/pet. Depois do signup, o job é
  **reclamado** (linkado a `requested_by`/`pet_id`). Sem isso o hook não fecha.
- **`diet_plans` = perfil (1 ativo por pet), N:1 com histórico** — não log por refeição. Refeição-a-
  refeição é peso de UX sem ganho de retenção na v1; vira tabela `feeding_logs` separada se/quando.
- **`companion_state` por PET (1:1), não por usuário** — o mascote evolui com o **cuidado real do
  pet**, que é coletivo (qualquer co-dono confirma dose). Estado compartilhado segue o pet.
- **`chat_threads` por (user_id, pet_id)** com `visibility` — thread é "minha conversa"; compartilhar
  com outros membros é opt-in futuro (não-breaking).
- **`subscription` = cache do RevenueCat** (RC é a fonte de verdade). Gate premium é **per-user**;
  membership ≠ entitlement (dois gates ortogonais).

## v2 — onde a clínica pluga (sem refatorar a v1)

```mermaid
erDiagram
    clinics ||--o{ clinic_members : "tem staff"
    users   ||--o{ clinic_members : "trabalha em"
    clinics ||--o{ pet_members    : "é membro de pets (acesso)"
    pets    ||--o{ pet_members    : "tem"
    pets    ||--o{ clinical_records : "registro clínico (escrita da clínica)"

    pet_members {
        uuid principal_id PK, FK "user OU clinic"
        enum principal_type "user | clinic"
        uuid pet_id PK, FK
        enum role "owner | caretaker | clinic"
    }
```

> A v2 generaliza `pet_members` de `user_id` para `principal_id + principal_type`. Migração aditiva:
> as linhas v1 viram `principal_type='user'`. A carteira (vacina/medicação/peso) já é portátil —
> a clínica vira mais um membro com `role='clinic'` e ganha acesso de leitura + escreve em
> `clinical_records`. **Nenhuma tabela de saúde da v1 muda.**

---

## Peso: por que `date` e não `timestamptz` (#142)

`weight_entries.measured_at` é **`date`**, e é a única coluna do modelo que foge da convenção
`timestamptz` do §3 do `stack-decisions.md`. A divergência é deliberada e estava só no código até
esta issue:

- **A unidade real da medição é o DIA.** Pesa-se o pet uma vez, e o que o tutor e o gráfico querem
  saber é "quanto ele pesava naquele dia", não às 14h37. Guardar hora criaria precisão que o dado
  não tem.
- **`timestamptz` traria ambiguidade de fuso onde ela não existe.** "Pesei hoje de manhã" vira uma
  data diferente conforme o fuso de leitura — e um ponto do gráfico saltando de dia ao viajar seria
  um bug difícil de explicar e impossível de justificar.

**O que se perde, e é aceito:** duas pesagens no mesmo dia ficam indistinguíveis na ordenação (não
há unicidade por `(pet_id, measured_at)`, então as duas linhas existem, mas nada diz qual veio
antes). Para peso de pet isso não tem consequência clínica. Se um dia tiver — pesagem hospitalar,
pós-cirúrgico —, aí é migração consciente, não conserto de drift.

Nomes: a tabela é `weight_entries` (não `weights`) e a coluna é `weight_kg` (não `value_kg`). O
código é a fonte; este documento foi alinhado a ele.
