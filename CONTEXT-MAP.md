# CONTEXT-MAP — Glossário do domínio (Nino)

Linguagem ubíqua do Nino, dividida por contexto (bounded context) do monorepo. O mesmo termo pode
ter uma nuance diferente por contexto — ex. "Cartoon do Pet" é hook viral renderizado no mobile e
é artefato de pipeline gerado no backend.

## Contextos

- **[apps/mobile/CONTEXT.md](apps/mobile/CONTEXT.md)** — vocabulário de apresentação/UX: o que o
  tutor vê e interage no app (Companheiro, Arquétipo, Skin, Fantasia, Set de Expressões...).
- **[apps/api/CONTEXT.md](apps/api/CONTEXT.md)** — vocabulário de dados/negócio: o que é
  persistido e processado no backend (Tutor, Membro do pet, Carteira, Dr. Pet, pipeline de
  geração...).

`packages/shared` não tem `CONTEXT.md` próprio — hospeda os contratos Zod/enums que *implementam*
os termos definidos nos dois contextos acima (`packages/shared/src/contracts`), não define
vocabulário novo.

## Decisões (ADRs)

`docs/adr/` na raiz continua único — decisões de sistema que atravessam os dois contextos (ex.
ADR 0001 Cartoon estático, ADRs 0003-0006 stack do backend). Se/quando surgir uma decisão
específica de um único contexto, ela vai em `apps/<app>/docs/adr/`.

## Nota

`CONTEXT.md` na raiz virou um redirect stub — vários docs (`README.md`, ADRs,
`docs/product/monetization.md`) ainda apontam pro caminho antigo. Os termos de verdade vivem nos
arquivos por contexto acima.
