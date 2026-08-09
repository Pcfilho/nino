import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, Screen } from '@/components/ui';

import type { FormScreenIds } from './ids';

export interface FormLayoutProps {
  ids: FormScreenIds;
  systemError?: string | null;
  saving?: boolean;
  saveDisabled?: boolean;
  onSave: () => void | Promise<void>;
  footerExtra?: ReactNode;
  children: ReactNode;
}

export function FormLayout({
  ids,
  systemError,
  saving,
  saveDisabled,
  onSave,
  footerExtra,
  children,
}: FormLayoutProps) {
  const { t } = useTranslation();

  return (
    <Screen
      variant="form"
      testID={ids.screen}
      scrollTestID={ids.scroll}
      footer={
        <>
          <Button
            testID={ids.save}
            title={t('common.save')}
            loading={saving}
            disabled={saveDisabled}
            onPress={() => void onSave()}
          />
          {footerExtra}
        </>
      }
    >
      {systemError ? <Banner tone="error" testID={ids.error} message={systemError} /> : null}
      <View className="gap-5" testID={ids.form}>
        {children}
      </View>
    </Screen>
  );
}
