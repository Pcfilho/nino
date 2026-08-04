import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Banner, Button, Screen } from '@/components/ui';

import type { FormScreenIds } from './ids';

export interface FormLayoutProps {
  ids: FormScreenIds;
  /** Copy já resolvida da falha de rede/persistência; `null`/ausente enquanto não houve. */
  systemError?: string | null;
  /** A mutação está em voo — o rodapé mostra a espera no lugar do rótulo. */
  saving?: boolean;
  /** O gesto ainda não vale a tentativa (campo obrigatório vazio). */
  saveDisabled?: boolean;
  onSave: () => void | Promise<void>;
  /** Segunda ação do rodapé. Hoje só a carteira de vacinação tem uma ("Excluir"). */
  footerExtra?: ReactNode;
  children: ReactNode;
}

/**
 * O corpo das seis telas de formulário do #404: shell, rodapé fixo e o aviso de falha ao salvar.
 *
 * O rótulo do botão mora AQUI e não no chamador porque as seis passavam a mesma
 * `t('common.save')` — copy repetida seis vezes é seis lugares para ela divergir. O que continua
 * do chamador é tudo que muda por tela: o que desabilita o gesto, o que é uma falha de sistema e
 * qual é a segunda ação, quando existe.
 *
 * §8 regra 4: formulário NÃO desenha título — ele vem do header nativo declarado no `_layout`
 * (`navegacao.md` §4, balde 2). Por isso não há `title` nesta interface, e não é esquecimento.
 */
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
      {/* Erro de rede/sistema é `destructive` de propósito: a regra 7 do #404 é sobre erro de
          CAMPO (o pêssego de atenção que o `TextField` carrega), e `spec-02 §5` reserva
          `destructive` pro erro de sistema. */}
      {systemError ? <Banner tone="error" testID={ids.error} message={systemError} /> : null}
      <View className="gap-5" testID={ids.form}>
        {children}
      </View>
    </Screen>
  );
}
