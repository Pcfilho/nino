import { TextInput, View, type TextInputProps } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { FieldError } from './FieldError';
import { Text } from './Text';

// A casca do campo — a MESMA string que `padroes-de-tela.md` §1 contou copiada em 14 arquivos.
// Sai daqui em duas partes de propósito: o corpo do `DateField`/`TimeField` no iOS embrulha o
// widget nativo (que já traz a própria altura) e por isso usa `py-2`, não `py-4`. Uma constante
// só forçaria aqueles dois a reescrever a superfície inteira pra mudar um padding — que é
// exatamente como as 14 cópias nasceram.
export const FIELD_SURFACE = 'rounded-card border border-border bg-card px-4';
export const TEXT_FIELD_INPUT = `${FIELD_SURFACE} py-4 text-foreground`;

export interface TextFieldInputProps extends Omit<TextInputProps, 'placeholderTextColor'> {
  /** Pinta o perímetro de atenção: o erro precisa ser visível NO campo, não só na mensagem. */
  invalid?: boolean;
}

/**
 * Só o corpo do campo. Separado do `TextField` porque `DateField`/`TimeField` reaproveitam o
 * corpo mas **não** o rótulo: o rótulo deles é `accessibilityLabel` do widget nativo.
 */
export function TextFieldInput({ invalid = false, className, style, ...rest }: TextFieldInputProps) {
  return (
    // `placeholderTextColor` vem DEPOIS do spread, e isso é a garantia mecânica de que ele não é
    // sobrescrito — o `Omit` no tipo só protege quem compila. Sem cor, quem escolhe o placeholder
    // é o UIKit, e ele mede 1,73:1 sobre o card (#570, "não consigo ler o placeholder" no
    // TestFlight 20). `ink-soft` dá 5,64:1; `ink-mute`, 3,82:1 — reprova AA pra texto normal, que
    // é o tamanho do placeholder. (`muted-foreground` é o MESMO hex de `ink-soft` hoje, então
    // trocar de nome aqui não muda um pixel — muda qual token se move no dia em que um deles
    // precisar de folga.) Cerca: `TextField.test.tsx` + `scripts/check-textinput-placeholder-color.js`.
    <TextInput
      {...rest}
      placeholderTextColor={colors['ink-soft']}
      // Erro de CAMPO usa o pêssego de atenção, nunca `destructive` — a mesma regra que o
      // `FieldError` já segue (spec-02 §5 / spec-12 §3: vermelho é falha de sistema). A borda
      // pêssego mede 1,73:1 sobre o card e por isso é REFORÇO, não o sinal: quem carrega o estado
      // de forma acessível é a mensagem embaixo, que é texto.
      className={cn(TEXT_FIELD_INPUT, invalid && 'border-accent', className)}
      // borderCurve não tem equivalente em className (mesmo caso do Card.tsx): o raio continua
      // vindo só do token via `rounded-card`, aqui só se liga o "squircle" nativo do iOS.
      style={[{ borderCurve: 'continuous' }, style]}
    />
  );
}

export interface TextFieldProps extends Omit<TextInputProps, 'placeholderTextColor'> {
  /** Obrigatório: campo é sempre alvo de teste, e `-label`/`-error` derivam daqui. */
  testID: string;
  label: string;
  error?: string | null;
  /** Formato esperado, limite, unidade — o que o tutor precisa saber ANTES de errar. */
  hint?: string;
}

export function TextField({ testID, label, error, hint, ...rest }: TextFieldProps) {
  return (
    <View className="gap-2">
      {/* 15 medium e 12 ink-soft (a dica) são os papéis `label` e `caption` do §4 de
          `padroes-de-tela.md` — grafia fechada da escala, não preferência local. */}
      <Text testID={`${testID}-label`} className="text-sm font-medium">
        {label}
      </Text>
      {/* `accessibilityLabel` antes do spread: é default, não lei — um campo cujo rótulo visível
          não basta pro VoiceOver (ex.: "kg" separado do número) ainda pode passar o seu. */}
      <TextFieldInput
        testID={testID}
        accessibilityLabel={label}
        invalid={Boolean(error)}
        {...rest}
      />
      {/* A dica continua visível COM erro: ela diz o formato esperado, e o instante em que o tutor
          erra o formato é o pior momento possível pra esconder qual era o formato. */}
      {hint ? (
        <Text testID={`${testID}-hint`} className="text-xs text-ink-soft">
          {hint}
        </Text>
      ) : null}
      <FieldError testID={`${testID}-error`} message={error} />
    </View>
  );
}
