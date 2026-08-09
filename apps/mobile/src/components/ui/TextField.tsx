import { TextInput, View, type TextInputProps } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { FieldError } from './FieldError';
import { Text } from './Text';

export const FIELD_SURFACE = 'rounded-card border border-border bg-card px-4';
export const TEXT_FIELD_INPUT = `${FIELD_SURFACE} py-4 text-foreground`;

export interface TextFieldInputProps extends Omit<TextInputProps, 'placeholderTextColor'> {
  invalid?: boolean;
}

export function TextFieldInput({ invalid = false, className, style, ...rest }: TextFieldInputProps) {
  return (
    <TextInput
      {...rest}
      placeholderTextColor={colors['ink-soft']}
      className={cn(TEXT_FIELD_INPUT, invalid && 'border-accent', className)}
      style={[{ borderCurve: 'continuous' }, style]}
    />
  );
}

export interface TextFieldProps extends Omit<TextInputProps, 'placeholderTextColor'> {
  testID: string;
  label: string;
  error?: string | null;
  hint?: string;
}

export function TextField({ testID, label, error, hint, ...rest }: TextFieldProps) {
  return (
    <View className="gap-2">
      <Text testID={`${testID}-label`} className="text-sm font-medium">
        {label}
      </Text>
      <TextFieldInput
        testID={testID}
        accessibilityLabel={label}
        invalid={Boolean(error)}
        {...rest}
      />
      {hint ? (
        <Text testID={`${testID}-hint`} className="text-xs text-ink-soft">
          {hint}
        </Text>
      ) : null}
      <FieldError testID={`${testID}-error`} message={error} />
    </View>
  );
}
