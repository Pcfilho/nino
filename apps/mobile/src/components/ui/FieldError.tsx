import { Text } from './Text';

export interface FieldErrorProps {
  testID: string;
  message?: string | null;
}

export function FieldError({ testID, message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <Text testID={testID} className="self-start rounded-full bg-accent px-3 py-1 text-xs text-accent-foreground">
      {message}
    </Text>
  );
}
