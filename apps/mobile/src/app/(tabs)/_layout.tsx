import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useTranslation } from 'react-i18next';

import { sessionGateFallback, useSessionGate } from '@/auth/useSessionGate';
import { colors } from '@/constants/tokens';

// Tab bar nativa (#227) — shell de navegação que faltava (achado nº1 da Lupa no #223: o app
// inteiro era push/back a partir do Perfil, sem arquitetura de navegação). Liquid Glass de graça
// no iOS 26+ (nota design-liquid-glass-nino-g); ThemeProvider já cobre o app inteiro desde a raiz
// em `app/_layout.tsx`, então não duplicamos aqui.
//
// #374 · O SHELL DE TABS É ÁREA AUTENTICADA (decisão do Paulo, 2026-07-22).
//
// O que isto fecha: até aqui o app não tinha NENHUMA rota protegida. A única checagem de sessão
// vivia em `app/index.tsx`, e ela só roda na rota `/` — mas `app.json` declara `"scheme": "nino"`,
// então qualquer rota do shell abria por deep link `nino://<rota>` sem passar por lá.
//
// O dano NÃO era vazamento de dados: toda query do shell se auto-desabilita sem usuário
// (`enabled: Boolean(user && petId)`), e `usePetHealthExport` exige token antes de chamar a API.
// O dano era pior de outro jeito: as telas abriam VAZIAS E MUDAS. O tutor não descobria que o
// problema era falta de conta, e não existe CTA de login em nenhuma das quatro tabs.
//
// Por que o guard mora AQUI e não em cada tela: o grupo é a fronteira. Guard por tela é uma lista
// que envelhece — a próxima tela do shell nasceria desprotegida, que é exatamente a forma como
// isto começou. Como o deep link monta a cadeia de layouts antes da tela, barrar no grupo cobre
// `/medical-history`, `/pet-health-export` e toda rota futura de graça.
//
// Para ONDE ele manda, e o porquê de cada espera, vive em `@/auth/useSessionGate` — #486 tirou a
// decisão daqui porque ela estava DUPLICADA, idêntica, com `app/nino-interview.tsx`, e as cercas
// são por rota: mudar um e esquecer o outro não deixava nenhum teste vermelho.
//
// O que isto NÃO faz: não toca o funil nem o corredor de compartilhar/salvar sem conta (#340).
// Nada disso vive sob `(tabs)`.
export default function TabsLayout() {
  const { t } = useTranslation();
  const gate = useSessionGate();

  if (gate.status !== 'allowed') return sessionGateFallback(gate);

  return (
    // #239: sem tintColor, a tab ativa cai no azul default do sistema — NativeTabsView.ios.js
    // liga props.tintColor direto em tabBarTintColor, então isso já resolve nos dois SOs.
    <NativeTabs tintColor={colors.primary}>
      {/* #373: "daily-digest" virou "(hoje)" — a tab ganhou Stack próprio pra hospedar
          `/nino-evolution` como push (ver `(tabs)/(hoje)/_layout.tsx`). */}
      <NativeTabs.Trigger name="(hoje)">
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
        <NativeTabs.Trigger.Label>{t('tabs.home')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(health)">
        <NativeTabs.Trigger.Icon sf="heart.text.square.fill" md="health_and_safety" />
        <NativeTabs.Trigger.Label>{t('tabs.health')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(dr-pet)">
        <NativeTabs.Trigger.Icon sf="stethoscope" md="chat" />
        <NativeTabs.Trigger.Label>{t('tabs.drPet')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(pet-profile)">
        <NativeTabs.Trigger.Icon sf="person.crop.circle.fill" md="person" />
        <NativeTabs.Trigger.Label>{t('tabs.profile')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
