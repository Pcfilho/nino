import { useEffect, useRef } from 'react';

import type { useGeneration } from '@/hooks/useGeneration';
import { trackWithSession } from '@/lib/analytics';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

type VisionIdentity = ReturnType<typeof useGeneration>['identity'];

/**
 * #341 / contrato §7 item 5: aqui o cano da vision finalmente encosta no app. A identidade
 * vem do poll, é tudo-ou-nada (§2) e nunca vira pergunta: a ESPÉCIE do pet é medida na foto,
 * não perguntada ao tutor (critério de aceite da issue). Sem esta escrita, `species` fica
 * `null` no store, `useSeedPetFromOnboarding()` sempre estoura `missing_species` e o pet
 * nunca é criado depois do signup — a quebra silenciosa que a #334 diagnosticou.
 *
 * Job NOVO invalida a identidade do anterior na hora, antes de saber o que a vision vai dizer.
 * A segunda foto pode ser de outro pet: se a vision devolvesse `null` nela (confiança < 0,55,
 * §2) e a identidade velha sobrevivesse, o seed criaria o gato como cachorro. A limpeza é o
 * caso base; a escrita da identidade é o caso feliz.
 *
 * O `jobId` que entra aqui é o DO POLL (#341), não o jobId efetivo do #339. A identidade só
 * existe enquanto o poll existe; um cartoon restaurado do disco traz jobId sem identidade
 * nenhuma, e deixá-lo entrar aqui zeraria a identidade sem nada para pôr no lugar.
 */
export function useVisionIdentitySync(polledJobId: string | null, identity: VisionIdentity) {
  // Só `setVisionIdentity` — ele é o escritor único do que a vision viu e deriva `species` junto
  // (ver o store). Escrever a espécie por fora aqui reabriria a janela de uma sobreviver à outra.
  const setVisionIdentity = useOnboardingStore((state) => state.setVisionIdentity);
  const identityJobRef = useRef<string | null>(null);
  const trackedIdentityJobRef = useRef<string | null>(null);

  useEffect(() => {
    if (!polledJobId) return;
    if (identityJobRef.current !== polledJobId) {
      identityJobRef.current = polledJobId;
      setVisionIdentity(null);
    }
    if (!identity) return;
    setVisionIdentity(identity);
    if (trackedIdentityJobRef.current === polledJobId) return;
    trackedIdentityJobRef.current = polledJobId;
    // Telemetria por CAMPO presente, não pelo objeto: com identidade não-nula só `species` e
    // `confidence` são garantidos; os demais podem vir `null` individualmente (§2). Medir quais
    // chegam é o que diz se a entrevista do Nino (#346) vai confirmar ou perguntar.
    trackWithSession('vision_identity_received', {
      generation_job_id: polledJobId,
      species: identity.species,
      confidence: identity.confidence,
      has_breed_guess: identity.breedGuess !== null,
      has_base_color: identity.baseColor !== null,
      has_coat_length: identity.coatLength !== null,
    });
  }, [identity, polledJobId, setVisionIdentity]);
}
