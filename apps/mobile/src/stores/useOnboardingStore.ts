import type { GenerationPetIdentity } from '@nino/shared';
import { create } from 'zustand';

type Species = 'dog' | 'cat';

// Rascunho do pet coletado no onboarding — alimenta a captura/geração.
//
// Os dois campos de arquétipo saíram na #337: `ninoArchetype` alimentava os cards do welcome,
// cortados no #300, e `archetype` (RigArchetype) alimentava o ArchetypeStep, que nenhuma rota
// montava. Ambos eram escolhas que não se manifestavam no cartoon devolvido — a lei da spec-06
// §10.2. `species` continua porque a vision passa a preenchê-la (#333), e `petName` porque o
// nome é perguntado depois do reveal (#341).
interface OnboardingState {
  /**
   * DERIVADO de `visionIdentity` — não tem setter próprio, e isso é a regra, não um esquecimento.
   * A #334 nasceu de um `setSpecies` público que ficou sem chamador em produção depois da #337:
   * o campo continuava existindo, `useSeedPetFromOnboarding()` continuava lendo, e ninguém
   * escrevia. Um writer solto aqui também seria apagado pela próxima escrita da identidade.
   * Quem quiser mudar a espécie muda a identidade.
   */
  species: Species | null;
  petName: string;
  /**
   * Identidade que a vision extraiu da foto (espécie, raça, cor, pelo...), devolvida pelo poll
   * da geração e escrita aqui pela rota `/capture` (#341, fechando o TODO que a #346 deixou).
   * É a matéria-prima da entrevista do Nino (#346): com ela o Nino CONFIRMA o que já viu; sem
   * ela PERGUNTA — degradação prevista, nunca tela vazia.
   *
   * `identity` é tudo-ou-nada no contrato (`docs/backend/generation-funnel-contract.md` §2):
   * vem `null` inteira quando o job não terminou, a vision não viu pet, a confiança ficou
   * abaixo de 0.55 ou a espécie é nula. Presente, só `species` e `confidence` são garantidos;
   * `breedGuess`/`baseColor`/`coatLength`/`earType`/`faceShape` podem vir `null` individualmente.
   */
  visionIdentity: GenerationPetIdentity | null;
  setPetName: (petName: string) => void;
  /**
   * Escritor único do que a vision viu. Escreve `visionIdentity` **e** deriva `species` na mesma
   * transição, de propósito: escrever as duas em chamadas separadas abre a janela de uma
   * sobreviver à outra. O caso concreto é uma 2ª foto, de OUTRO pet, cuja vision devolve `null`
   * (confiança < 0.55) — a espécie do pet anterior sobreviveria e o seed criaria um gato como
   * cachorro. Por isso `setVisionIdentity(null)` também zera `species`.
   */
  setVisionIdentity: (identity: GenerationPetIdentity | null) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  species: null,
  petName: '',
  visionIdentity: null,
  setPetName: (petName) => set({ petName }),
  setVisionIdentity: (visionIdentity) =>
    set({ visionIdentity, species: visionIdentity?.species ?? null }),
  reset: () => set({ species: null, petName: '', visionIdentity: null }),
}));
