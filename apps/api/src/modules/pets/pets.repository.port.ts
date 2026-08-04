import type { NewPetRow, PetRow } from '../../db/schema/pets';

export const PETS_REPOSITORY = Symbol('PETS_REPOSITORY');

/**
 * O que a transação de exclusão do pet (#423) decidiu.
 *
 * `storageRefs` é a intenção já gravada no outbox `storage_deletions` (motivo `pet_deleted`) NA
 * MESMA transação que apaga as linhas — não é "já apagado". `PetsService` é quem tenta apagar de
 * verdade depois, com o outbox como rede de segurança se a tentativa falhar (ver o comentário do
 * schema `storage_deletions` para o porquê da ordem banco-primeiro).
 *
 * `shared` é a resposta à pergunta 2 da #423 ("pet compartilhado"): quando outro tutor também é
 * membro, nada de storage é agendado e nem o pet nem o histórico de saúde dele são tocados — só o
 * vínculo de quem pediu sai. Mesma regra que `AccountDeletionRepository` já usa para pet
 * compartilhado na exclusão de conta (#392). É a direção mais perigosa do hard delete: sem essa
 * bifurcação, um co-tutor apagaria o histórico médico do outro.
 */
export interface PetDeletionOutcome {
  storageRefs: string[];
  shared: boolean;
}

export interface PetsRepositoryPort {
  create(row: NewPetRow, userId: string): Promise<PetRow>;
  listForUser(userId: string): Promise<PetRow[]>;
  findForUser(id: string, userId: string): Promise<PetRow | null>;
  update(id: string, userId: string, patch: Partial<PetRow>): Promise<PetRow | null>;
  /** `null` quando o pet não existe (ou já foi excluído) ou o usuário não é membro dele. */
  deletePet(id: string, userId: string): Promise<PetDeletionOutcome | null>;
}
