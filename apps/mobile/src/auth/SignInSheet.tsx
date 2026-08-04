import { useSignIn } from '@clerk/expo';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView } from 'react-native';

import { Banner, Button, SheetScreen, Text, TextFieldInput } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';

import { AppleSignInButton } from './AppleSignInButton';

interface SignInSheetProps {
  onSuccess: () => void;
}

type Step = 'form' | 'verify';

// #478 · A METADE QUE FALTAVA. O app tinha cadastro e não tinha ENTRADA: `grep -rn "signIn"` em
// `apps/mobile/src` não devolvia nada. Enquanto o shell abria para qualquer um, o buraco ficava
// escondido — quem perdia a sessão via telas vazias, mas não era mandado a lugar nenhum. O #374
// fechou o shell e trocou aquele furo por um BECO visível: o tutor com conta que troca de celular
// (ou reinstala, ou tem o token expirado) aterrissa na casa ANÔNIMA e é convidado a criar OUTRA
// conta, com a carteira de vacina, o histórico e as medicações do pet dele intactos no servidor e
// sem caminho de volta. Num app de saúde isso é o pior tipo de perda: os dados existem e o app
// finge que o tutor é novo.
//
// SEM SENHA (decisão do dono do produto): entrar e criar conta usam o MESMO desenho de dois
// passos — e-mail, depois código de 6 dígitos por e-mail — via `signIn.emailCode` da Signal API
// do Clerk Core 3, espelhando `signUp.verifications` do `SignUpSheet`. Magic link foi considerado
// e recusado: em celular ele tira o tutor do app, depende de universal link e quebra quando o
// e-mail abre noutro aparelho.
//
// O QUE NÃO É DECISÃO MINHA e está declarado no PR: a aparência final e onde exatamente o ponto de
// entrada mora. Ele nasce dentro do próprio sheet de cadastro (ver `SignUpSheet`), que é onde a
// conversa sobre conta já acontece — assim TODA porta que hoje abre cadastro passa a oferecer
// entrada, sem inventar superfície nova em tela nenhuma. Gate visual do Paulo decide se fica.
export function SignInSheet({ onSuccess }: SignInSheetProps) {
  const { t } = useTranslation();
  const { signIn } = useSignIn();
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // A MENSAGEM DO CLERK NUNCA VAI PRA TELA, e isso não é preferência de tom — são duas razões
  // duras, medidas nas tipagens instaladas:
  //
  // 1. `ClerkError.message` é texto de DESENVOLVEDOR. A própria tipagem diz "should not be shown
  //    to the user", e o construtor o formata como `Clerk: <msg>\n\n(code="...")\n\nDocs: <url>`.
  //    O tutor veria o nome do fornecedor, um código interno e uma URL de documentação.
  // 2. Pior: ele pode distinguir "esse e-mail não existe" de "código errado", o que é enumeração
  //    de usuários numa tela pública. A copy neutra do `auth.signin.error` existe exatamente para
  //    não responder essa pergunta a quem não devia poder fazê-la.
  //
  // A mensagem crua não se perde: ela vai pro analytics, que é onde diagnóstico mora. Mesma
  // doutrina de `lib/generationErrors.ts` ("a mensagem crua vai pro Sentry/track, nunca pra tela").
  function fail(step: string, detail?: string) {
    setError(t('auth.signin.error'));
    trackWithSession('signin_failed', { step, detail: detail ?? null });
  }

  function reset() {
    setStep('form');
    setEmail('');
    setCode('');
    setError(null);
    setSubmitting(false);
  }

  async function finalize() {
    // Qualquer status que não seja `complete` é um segundo fator que este app não configurou
    // (MFA, TOTP). Fingir sucesso aqui deixaria o tutor num sheet fechado e ainda deslogado, sem
    // saber por quê — a fala genérica é honesta, e o `step` no analytics é o que nos conta se isso
    // acontece de verdade em produção.
    if (signIn.status !== 'complete') {
      fail('incomplete');
      return;
    }
    try {
      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        fail('finalize', finalizeError.message);
        return;
      }
      trackWithSession('signin_completed');
      reset();
      onSuccess();
    } catch (thrown) {
      // O `catch` não é decoração defensiva: `signIn.finalize()` do Clerk LANÇA quando não há
      // `createdSessionId` — e esse `throw` fica FORA do wrapper que converte erro em `{ error }`
      // (diferente do `signUp.finalize`, onde ele está dentro). Sem este bloco a rejeição vira
      // unhandled, o `finally` desliga o spinner, e o tutor fica com um botão que pisca e não faz
      // nada, para sempre — falha silenciosa, o pior tipo.
      fail('threw', thrown instanceof Error ? thrown.message : String(thrown));
    }
  }

  async function submitForm() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: sendError } = await signIn.emailCode.sendCode({ emailAddress: email.trim() });
      if (sendError) {
        fail('send-code', sendError.message);
        return;
      }
      setStep('verify');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitCode() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: verifyError } = await signIn.emailCode.verifyCode({ code });
      if (verifyError) {
        fail('verify', verifyError.message);
        return;
      }
      await finalize();
    } finally {
      setSubmitting(false);
    }
  }

  // A CASCA DESTE SHEET SÃO DUAS PEÇAS, e nenhuma das duas substitui a outra:
  //
  // 1. `SheetScreen` traz o padding do §3.1 e SOMA o inset de baixo. O `insets.top + 24` que morava
  //    aqui era do tempo em que a rota nascia como card de tela cheia (#508/#574) — num formSheet
  //    de verdade o topo é do sheet nativo, e duplicá-lo só empurra o formulário pra dentro do
  //    teclado.
  // 2. O `ScrollView` por fora é o que mantém o CTA ALCANÇÁVEL. A detente `[0.75, 1]` do
  //    `_layout.tsx` não resolve o teclado sozinha: num 375×667 ela dá ~500pt de sheet e o teclado
  //    come ~260pt do fundo, então o botão de continuar cai abaixo da dobra com o campo em foco.
  //    `automaticallyAdjustKeyboardInsets` é o que devolve o fundo do conteúdo por rolagem — sem
  //    ele o `ScrollView` não tem o que rolar (conteúdo menor que o sheet) e o CTA fica preso sob o
  //    teclado, que é o defeito #574 pela porta do teclado.
  return (
    <ScrollView
      testID="signin-sheet"
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {step === 'form' ? (
        <SheetScreen
          footer={
            <>
              <Button
                testID="signin-submit"
                title={t('auth.signin.submit')}
                disabled={!email.trim()}
                loading={submitting}
                onPress={() => void submitForm()}
              />

              {/* O hook do Clerk é um módulo `.ios` — em Android/web ele nem existe do mesmo jeito
                  (stub que lança ao ser chamado), então a Apple é opção só nesta plataforma. */}
              {Platform.OS === 'ios' ? (
                <AppleSignInButton context="signin" onSuccess={onSuccess} />
              ) : null}
            </>
          }
        >
          <Text role="heading">{t('auth.signin.title')}</Text>
          <Text className="text-sm text-ink-soft">{t('auth.signin.subtitle')}</Text>

          {/* `TextFieldInput` e não `TextField`: o rótulo desta família é o `accessibilityLabel` (o
              placeholder já diz o formato), e um rótulo visível a mais por passo é altura a mais
              num sheet que já disputa espaço com o teclado. É o mesmo motivo pelo qual
              `DateField`/`TimeField` compõem o corpo sem o rótulo (§6). */}
          <TextFieldInput
            testID="signin-email-input"
            accessibilityLabel={t('auth.signin.emailLabel')}
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.signin.emailPlaceholder')}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          {error ? <Banner testID="signin-error" tone="error" message={error} /> : null}
        </SheetScreen>
      ) : (
        <SheetScreen
          footer={
            <Button
              testID="signin-verify-submit"
              title={t('auth.signin.verifySubmit')}
              disabled={!code.trim()}
              loading={submitting}
              onPress={() => void submitCode()}
            />
          }
        >
          <Text role="heading">{t('auth.signin.verifyTitle')}</Text>
          <Text className="text-sm text-ink-soft">{t('auth.signin.verifyHint', { email })}</Text>

          <TextFieldInput
            testID="signin-code-input"
            accessibilityLabel={t('auth.signin.codeLabel')}
            value={code}
            onChangeText={setCode}
            placeholder={t('auth.signin.codePlaceholder')}
            keyboardType="number-pad"
          />

          {error ? <Banner testID="signin-verify-error" tone="error" message={error} /> : null}
        </SheetScreen>
      )}
    </ScrollView>
  );
}
