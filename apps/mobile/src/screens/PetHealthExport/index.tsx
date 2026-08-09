import * as FileSystem from 'expo-file-system/legacy';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'react-native-qrcode-svg';
import { View } from 'react-native';

import { Banner, Button, Card, ListItem, Screen, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import {
  useCreatePetHealthExport,
  useRevokePetHealthExport,
} from '@/hooks/queries/usePetHealthExport';
import { track } from '@/lib/analytics';

export function PetHealthExportScreen() {
  const { t } = useTranslation();
  const { petId = '' } = useLocalSearchParams<{ petId: string }>();
  const create = useCreatePetHealthExport(petId);
  const revoke = useRevokePetHealthExport(petId);
  const [sharing, setSharing] = useState(false);

  const generate = async () => {
    const link = await create.mutateAsync();
    track('pet_health_export_created', { pet_id: petId, expires_at: link.expiresAt });
  };

  const sharePdf = async () => {
    if (!create.data || !FileSystem.documentDirectory) return;
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('sharing unavailable');
      const destination = `${FileSystem.documentDirectory}nino-carteira-${petId}.pdf`;
      const result = await FileSystem.downloadAsync(create.data.pdfUrl, destination);
      await Sharing.shareAsync(result.uri, {
        mimeType: 'application/pdf',
        dialogTitle: t('petHealthExport.shareTitle'),
      });
      track('pet_health_pdf_shared', { pet_id: petId });
    } catch {
      create.reset();
    } finally {
      setSharing(false);
    }
  };

  const revokeLink = async () => {
    if (!create.data) return;
    await revoke.mutateAsync(create.data.id);
    track('pet_health_export_revoked', { pet_id: petId });
    create.reset();
  };

  return (
    <Screen testID="pet-health-export-screen">
      <Text className="text-muted-foreground">{t('petHealthExport.subtitle')}</Text>

      {create.data ? (
        <>
          <Card className="items-center gap-3" testID="pet-health-export-qr">
            <View className="rounded-card bg-card p-5">
              <QRCode
                value={create.data.publicUrl}
                size={210}
                color={colors.foreground}
                backgroundColor={colors.card}
              />
            </View>
            <Text role="caption" className="text-center">
              {t('petHealthExport.expires', {
                date: new Date(create.data.expiresAt).toLocaleDateString(),
              })}
            </Text>
          </Card>

          <Button
            testID="pet-health-export-share-pdf"
            title={t('petHealthExport.sharePdf')}
            loading={sharing}
            onPress={() => void sharePdf()}
          />

          <Card className="p-0 py-1">
            <ListItem
              testID="pet-health-export-renew"
              icon="arrow.clockwise"
              title={t('petHealthExport.renew')}
              onPress={() => {
                if (create.isPending) return;
                void generate();
              }}
            />
            <View className="mx-4 h-px bg-border" />
            <ListItem
              testID="pet-health-export-revoke"
              icon="trash"
              destructive
              title={t('petHealthExport.revoke')}
              onPress={() => {
                if (revoke.isPending) return;
                void revokeLink();
              }}
            />
          </Card>
        </>
      ) : (
        <Button
          testID="pet-health-export-generate"
          title={t('petHealthExport.generate')}
          loading={create.isPending}
          onPress={() => void generate()}
        />
      )}

      {create.isError || revoke.isError ? (
        <Banner tone="error" testID="pet-health-export-error" message={t('petHealthExport.error')} />
      ) : null}
    </Screen>
  );
}
