import * as Haptics from 'expo-haptics';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { trackWithSession } from '@/lib/analytics';
import { requestReviewForGesture } from '@/lib/reviewPromptGesture';
import type { ShareIntent } from '@/stores/useSheetReturnStore';

import type { ShareCardFormat } from './ShareCard';

export interface ShareCorridorRefs {
  stories: RefObject<View | null>;
  feed: RefObject<View | null>;
}

export interface ShareCorridorExecutor {
  busy: boolean;
  error: string | null;
  saved: boolean;
  deniedFormat: ShareCardFormat | null;
  runFormat: (format: ShareCardFormat, intent: ShareIntent, jobId: string | null) => Promise<void>;
}

export function useShareCorridorExecutor(refs: ShareCorridorRefs): ShareCorridorExecutor {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [deniedFormat, setDeniedFormat] = useState<ShareCardFormat | null>(null);

  async function handleShare(format: ShareCardFormat, jobId: string | null) {
    trackWithSession('share_format', { format, generation_job_id: jobId });
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      setError(t('reveal.shareUnavailable'));
      return;
    }
    const uri = await captureRef(refs[format], { format: 'png', result: 'tmpfile' });
    trackWithSession('share_card_generated', { format, generation_job_id: jobId });
    await Sharing.shareAsync(uri, { dialogTitle: t('reveal.shareDialogTitle') });
    trackWithSession('portrait_shared', { format, generation_job_id: jobId });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    void requestReviewForGesture('shared', jobId);
  }

  async function handleSave(format: ShareCardFormat, jobId: string | null) {
    trackWithSession('save_format', { format, generation_job_id: jobId });
    const permission = await MediaLibrary.requestPermissionsAsync(true);
    if (!permission.granted) {
      trackWithSession('portrait_save_denied', { format, generation_job_id: jobId });
      setDeniedFormat(format);
      setError(t('reveal.savePermissionDenied'));
      return;
    }
    const uri = await captureRef(refs[format], { format: 'png', result: 'tmpfile' });
    trackWithSession('share_card_generated', { format, generation_job_id: jobId });
    await MediaLibrary.saveToLibraryAsync(uri);
    trackWithSession('portrait_saved', { format, generation_job_id: jobId });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setSaved(true);
    void requestReviewForGesture('saved', jobId);
  }

  async function runFormat(format: ShareCardFormat, intent: ShareIntent, jobId: string | null) {
    setError(null);
    setSaved(false);
    setDeniedFormat(null);
    setBusy(true);
    try {
      if (intent === 'save') {
        await handleSave(format, jobId);
      } else {
        await handleShare(format, jobId);
      }
    } catch {
      setError(t(intent === 'save' ? 'reveal.saveError' : 'reveal.shareError'));
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, saved, deniedFormat, runFormat };
}
