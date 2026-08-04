# 3. Posse do pet = membership N:N + multitenancy row-level

Data: 2026-06-28
Status: Aceito

## Contexto

A v1 (tutor B2C) parecia pedir "1 pet, 1 dono". Mas o requisito real é **N:N nos dois sentidos**
desde o backend dia 1: um pet tem **vários donos** (casal/família compartilham o mesmo pet) e um
dono tem **vários pets**. A v2 (B2B2C) ainda acrescenta a **clínica** compartilhando o pet (carteira
portátil). Modelar single-owner agora contaminaria todo authz e toda query de saúde, exigindo
reescrita cara na v2.

## Decisão

- **Sem `owner_id`.** Posse é uma linha em `pet_members(pet_id, user_id, role)`, PK composta. Todo
  pet nasce com ≥1 linha `role='owner'`. Co-donos **flat** na v1 (todos iguais).
- **Authz = "é membro do pet?"** (mesma checagem v1 e v2).
- **Multitenancy = row-level**, não schema/db-per-tenant — porque o **mesmo** pet/carteira cruza
  fronteiras (tutor E clínica veem o mesmo dado); isolar por schema é impossível.
- **v2** generaliza `pet_members` p/ `principal_id + principal_type (user|clinic)`; as linhas v1
  viram `principal_type='user'` (migração aditiva, nenhuma tabela de saúde muda).
- **Delete vs leave:** deletar pet = sempre livre p/ owner (soft-delete cascateia membership);
  remover o **último** membro = vira deletar pet (com confirmação). Nunca há pet órfão.
- **Billing per-user:** entitlement (Pro) mora no `user`, **≠ membership**. Dois gates ortogonais —
  membership dá acesso ao dado do pet (núcleo grátis); entitlement libera premium (Dr Pet, geração)
  por usuário que age. Sem campo `payer` no pet.

## Consequências

- ✅ Authz uniforme v1→v2; zero refactor de "owner_id = me" quando a clínica entra.
- ✅ Compartilhamento casal/família nativo desde o dia 1.
- ⚠️ +1 join nas queries da v1; invariante "pet tem ≥1 owner" no app (não no schema).
- ⚠️ Toda query de saúde filtra por membership — guard central obrigatório.
