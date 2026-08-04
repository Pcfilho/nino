import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { Consent } from '@nino/shared';

import type { useGeneration } from '@/hooks/useGeneration';
import { usePermissionWarmUp } from '@/hooks/usePermissionWarmUp';
import { trackWithSession } from '@/lib/analytics';
import type { GuidedRetryReason } from '@/lib/guidedRetry';
import { setPendingConsentAction, takePendingConsentAction } from '@/lib/pendingConsentAction';
import { useConsentStore } from '@/stores/useConsentStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

export type PhotoSource = 'camera' | 'library';

interface UseCapturePhotoSourceOptions {
  /** #369: presente quando a captura foi aberta pelo Perfil, para amarrar a geração ao pet. */
  petId: string | null;
  generate: ReturnType<typeof useGeneration>['generate'];
}

/**
 * Como uma foto sai do aparelho e entra no pipeline — com o consent na frente e a confirmação
 * do tutor no meio.
 *
 * Extraído da rota (#404/#502, a decomposição do corredor) porque é um mecanismo inteiro, não
 * um pedaço de tela: três portas de entrada (CTA de câmera, CTA de galeria e a volta da rota
 * `/permission-warmup`, que é deep-linkável), um portão único de consent, e uma confirmação que
 * existe porque cada geração custa dinheiro. Quem desenha a tela não precisa saber disso; quem
 * mexe nisso não deveria precisar rolar por 1300 linhas de JSX.
 */
export function useCapturePhotoSource({ petId, generate }: UseCapturePhotoSourceOptions) {
  // #116 (LGPD): sem consent = sem captura. Aceito na rota `/consent` (spec-06 §6, #338); quem
  // aceitou na tela de prova chega aqui já com o aceite na mão.
  const consent = useConsentStore((state) => state.consent);
  // A intenção do toque (câmera/galeria) fica pendurada em `@/lib/pendingConsentAction` — módulo,
  // não `useRef`, porque `/consent` desmonta esta tela enquanto o sheet está aberto.
  const consentResolution = useSheetReturnStore((state) => state.consentResolution);
  const consumeConsentResolution = useSheetReturnStore((state) => state.consumeConsentResolution);
  const permissionAction = useSheetReturnStore((state) => state.permissionAction);
  const consumePermissionAction = useSheetReturnStore((state) => state.consumePermissionAction);
  // #17 (ADR 0002): contexto/valor antes do prompt nativo de câmera/galeria.
  const cameraWarmUp = usePermissionWarmUp('camera');
  const photoLibraryWarmUp = usePermissionWarmUp('photoLibrary');

  const [permissionDenied, setPermissionDenied] = useState(false);
  // #6: substitui o modal nativo do ImagePicker por uma câmera guiada embutida (overlay).
  const [guidedCameraOpen, setGuidedCameraOpen] = useState(false);
  // #291: geração tem custo real e likeness é crítico — foto pronta espera confirmação do
  // tutor antes do generate(), em vez de disparar o pipeline direto.
  const [pendingPhoto, setPendingPhoto] = useState<{ dataUrl: string; source: PhotoSource } | null>(
    null,
  );
  // #342: a dica da 2ª tentativa VIAJA com o usuário. Ela nasce no reveal (likeness reprovado) ou
  // na tela de erro (código de guard) e precisa estar visível AQUI, na hora de tirar a foto nova —
  // uma orientação que só existe na tela que ele abandonou não guia nada.
  const [guidedHint, setGuidedHint] = useState<GuidedRetryReason | null>(null);

  // #294 (achado do Sherlock no #294): trava de reentrância pro confirmPhoto. setPendingPhoto(null)
  // é assíncrono — dois toques em "Usar essa foto" antes do commit do re-render leem o mesmo
  // pendingPhoto não-nulo e passam os dois pela guarda do state. Um ref muda de valor na hora,
  // sem esperar render nenhum, então fecha a corrida que `disabled` (dirigido por state) não
  // fecharia sozinho.
  const confirmingRef = useRef(false);

  const handlePhotoReady = useCallback(
    (dataUrl: string, source: PhotoSource) => {
      // Garantia no tipo, não só na disciplina da UI: só chega aqui depois do gate de consent
      // (todo CTA de captura passa por runWithConsent), mas o guard prova pro TS — sem ele,
      // generate() exige Consent não-opcional e um call site futuro sem esse guard falharia em
      // runtime (400 do backend, que rejeita geração sem consentimento).
      if (!consent) return;
      setPermissionDenied(false);
      trackWithSession('photo_picked', { source });
      // #291: não gera ainda — a foto espera confirmação do tutor (etapa de confirmação).
      confirmingRef.current = false;
      setPendingPhoto({ dataUrl, source });
    },
    [consent],
  );

  const handleLibraryPicked = useCallback(
    async (result: ImagePicker.ImagePickerResult) => {
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.base64) return;
      const dataUrl = `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`;
      handlePhotoReady(dataUrl, 'library');
    },
    [handlePhotoReady],
  );

  const openGuidedCapture = useCallback(() => {
    setPermissionDenied(false);
    setGuidedCameraOpen(true);
  }, []);

  const pickPhoto = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPermissionDenied(true);
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        base64: true,
        quality: 0.8,
      });
      await handleLibraryPicked(result);
    } catch {
      setPermissionDenied(true);
    }
  }, [handleLibraryPicked]);

  const handleTakePhotoPress = useCallback(async () => {
    const shown = await cameraWarmUp.maybeShow();
    if (shown)
      router.push({ pathname: '/permission-warmup', params: { kind: 'camera', source: 'capture' } });
    else openGuidedCapture();
  }, [cameraWarmUp, openGuidedCapture]);

  const handlePickPhotoPress = useCallback(async () => {
    const shown = await photoLibraryWarmUp.maybeShow();
    if (shown)
      router.push({
        pathname: '/permission-warmup',
        params: { kind: 'photoLibrary', source: 'capture' },
      });
    else await pickPhoto();
  }, [photoLibraryWarmUp, pickPhoto]);

  // A única porta de entrada da captura (#338): com consent na mão, executa; sem consent, navega
  // para `/consent` e SEGURA a ação em `@/lib/pendingConsentAction`. Todo caminho novo pra
  // câmera/galeria chama runWithConsent, não openGuidedCapture/pickPhoto direto.
  const runWithConsent = useCallback(
    (action: (consent: Consent) => void) => {
      if (consent) {
        action(consent);
        return;
      }
      setPendingConsentAction(action);
      router.push({ pathname: '/consent', params: { source: 'capture' } });
    },
    [consent],
  );

  // Retorno da rota `/consent` (não devolve callback — devolve o MARCADOR `consentResolution`; o
  // Consent em si já está em `useConsentStore`). Só a resolução desta tela (`source: 'capture'`)
  // interessa aqui — `Onboarding` tem o próprio efeito.
  useEffect(() => {
    if (!consentResolution || consentResolution.source !== 'capture') return;
    consumeConsentResolution();
    const action = takePendingConsentAction();
    if (!consentResolution.accepted || !action) return;
    const acceptedConsent = useConsentStore.getState().consent;
    if (!acceptedConsent) return;
    action(acceptedConsent);
  }, [consentResolution, consumeConsentResolution]);

  // Volta da rota `/permission-warmup`: a rota é deep-linkável (expo-router registra
  // `nino://permission-warmup?kind=camera&source=capture` sozinho), então este efeito é uma porta
  // de entrada de verdade da captura — e por isso passa pelo mesmo runWithConsent dos CTAs.
  useEffect(() => {
    if (!permissionAction || permissionAction.source !== 'capture') return;
    const { kind } = permissionAction;
    consumePermissionAction();
    queueMicrotask(() => {
      runWithConsent(() => {
        if (kind === 'camera') openGuidedCapture();
        else void pickPhoto();
      });
    });
  }, [consumePermissionAction, openGuidedCapture, permissionAction, pickPhoto, runWithConsent]);

  const confirmPhoto = useCallback(() => {
    if (!pendingPhoto || !consent || confirmingRef.current) return;
    confirmingRef.current = true;
    trackWithSession('photo_confirmed', {
      source: pendingPhoto.source,
      // #342: fecha o ciclo da 2ª tentativa — dá pra medir se a foto nova veio com orientação.
      guided_retry_reason: guidedHint,
    });
    trackWithSession('photo_uploaded', { source: pendingPhoto.source });
    void generate(pendingPhoto.dataUrl, 'pixar', 'single', consent, petId);
    setPendingPhoto(null);
    // A dica cumpriu o papel: a foto nova já foi. Deixá-la de pé faria a próxima captura da
    // sessão nascer acusando um erro que não aconteceu.
    setGuidedHint(null);
  }, [pendingPhoto, consent, generate, guidedHint, petId]);

  const retakePhoto = useCallback(() => {
    if (!pendingPhoto) return;
    trackWithSession('photo_retaken', { source: pendingPhoto.source });
    const { source } = pendingPhoto;
    confirmingRef.current = false;
    setPendingPhoto(null);
    // Volta pro modo de origem (câmera reabre a captura guiada; galeria relança o picker),
    // não pra tela intermediária de botões.
    if (source === 'camera') openGuidedCapture();
    else void pickPhoto();
  }, [openGuidedCapture, pendingPhoto, pickPhoto]);

  const handleGuidedCaptured = useCallback(
    (dataUrl: string) => {
      setGuidedCameraOpen(false);
      handlePhotoReady(dataUrl, 'camera');
    },
    [handlePhotoReady],
  );

  const cancelGuidedCapture = useCallback(() => setGuidedCameraOpen(false), []);

  const denyCameraPermission = useCallback(() => {
    setGuidedCameraOpen(false);
    setPermissionDenied(true);
  }, []);

  return {
    consent,
    permissionDenied,
    guidedCameraOpen,
    pendingPhoto,
    guidedHint,
    setGuidedHint,
    runWithConsent,
    openGuidedCapture,
    handleTakePhotoPress,
    handlePickPhotoPress,
    pickPhoto,
    confirmPhoto,
    retakePhoto,
    handleGuidedCaptured,
    cancelGuidedCapture,
    denyCameraPermission,
  };
}
