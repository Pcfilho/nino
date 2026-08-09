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
  petId: string | null;
  generate: ReturnType<typeof useGeneration>['generate'];
}

export function useCapturePhotoSource({ petId, generate }: UseCapturePhotoSourceOptions) {
  const consent = useConsentStore((state) => state.consent);
  const consentResolution = useSheetReturnStore((state) => state.consentResolution);
  const consumeConsentResolution = useSheetReturnStore((state) => state.consumeConsentResolution);
  const permissionAction = useSheetReturnStore((state) => state.permissionAction);
  const consumePermissionAction = useSheetReturnStore((state) => state.consumePermissionAction);
  const cameraWarmUp = usePermissionWarmUp('camera');
  const photoLibraryWarmUp = usePermissionWarmUp('photoLibrary');

  const [permissionDenied, setPermissionDenied] = useState(false);
  const [guidedCameraOpen, setGuidedCameraOpen] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{ dataUrl: string; source: PhotoSource } | null>(
    null,
  );
  const [guidedHint, setGuidedHint] = useState<GuidedRetryReason | null>(null);

  const confirmingRef = useRef(false);

  const handlePhotoReady = useCallback(
    (dataUrl: string, source: PhotoSource) => {
      if (!consent) return;
      setPermissionDenied(false);
      trackWithSession('photo_picked', { source });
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

  useEffect(() => {
    if (!consentResolution || consentResolution.source !== 'capture') return;
    consumeConsentResolution();
    const action = takePendingConsentAction();
    if (!consentResolution.accepted || !action) return;
    const acceptedConsent = useConsentStore.getState().consent;
    if (!acceptedConsent) return;
    action(acceptedConsent);
  }, [consentResolution, consumeConsentResolution]);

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
      guided_retry_reason: guidedHint,
    });
    trackWithSession('photo_uploaded', { source: pendingPhoto.source });
    void generate(pendingPhoto.dataUrl, 'pixar', 'single', consent, petId);
    setPendingPhoto(null);
    setGuidedHint(null);
  }, [pendingPhoto, consent, generate, guidedHint, petId]);

  const retakePhoto = useCallback(() => {
    if (!pendingPhoto) return;
    trackWithSession('photo_retaken', { source: pendingPhoto.source });
    const { source } = pendingPhoto;
    confirmingRef.current = false;
    setPendingPhoto(null);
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
