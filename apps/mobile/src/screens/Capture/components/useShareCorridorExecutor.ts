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
  /** Formato cujo salvamento foi recusado — é o que permite oferecer a saída real que a copy de
   * recusa promete (compartilhar AGORA, no formato já escolhido). */
  deniedFormat: ShareCardFormat | null;
  runFormat: (format: ShareCardFormat, intent: ShareIntent, jobId: string | null) => Promise<void>;
}

/**
 * Motor de compartilhar/salvar do corredor de saída (#508) — extraído de `ShareFormatScreen` para
 * que a ORIGEM (`SingleReveal` no reveal, `AnonHomeScreen` na casa anônima) o execute depois que o
 * sheet `/share-format` já fechou.
 *
 * Por que a captura não pode mais morar no sheet: suspendendo o `router.back()`, a folha nativa de
 * compartilhamento aparece completa (`captureRef`/`Sharing.shareAsync` sempre funcionaram). Com
 * `back()` DEPOIS do `shareAsync`, o sheet que apresenta a folha é destruído no instante em que ela
 * sobe, e ela morre junto. Invertendo para `back()` ANTES, a folha também não aparece: a UIKit
 * descarta uma apresentação feita DURANTE o dismiss de outra. Não existe ordem dentro do sheet que
 * funcione — por isso a execução se muda para quem sobrevive ao fechamento: a origem.
 *
 * `refs` aponta para os `ShareCard` (com watermark) pré-renderizados fora da tela pela origem,
 * pelo tempo de vida inteiro dela — não remontados por este hook, mesmo mecanismo do
 * `PetShareScreen` (#508, PR #519). O arquivo compartilhado/salvo é sempre o card renderizado,
 * nunca o `portraitUrl` cru (spec-06 §9.4).
 */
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
    // #343 — o gesto medido aqui é ABRIR A FOLHA, não compartilhar: o `expo-sharing` descarta o
    // flag `completed` que o UIKit entrega, então quem abre e desiste chega nesta linha igual a
    // quem postou. Quem ler o bucket `shared` no PostHog tem que ler "abriu a folha".
    void requestReviewForGesture('shared', jobId);
  }

  async function handleSave(format: ShareCardFormat, jobId: string | null) {
    trackWithSession('save_format', { format, generation_job_id: jobId });
    // Permissão pedida NO MOMENTO DO TOQUE (nunca antecipada), write-only: o app só precisa
    // escrever no rolo, não ler.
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
    // #343 — salvar É o gesto de satisfação, e só o salvamento que deu certo (a recusa sai por
    // `return` acima, e a falha do `saveToLibraryAsync` estoura antes desta linha).
    void requestReviewForGesture('saved', jobId);
  }

  // Toda tentativa nova começa do zero: `saved`/`error`/`deniedFormat` são limpos juntos, senão
  // salvar em stories e falhar em feed deixaria o estado contando duas histórias ao mesmo tempo.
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
