import { Text } from './Text';

export interface FieldErrorProps {
  testID: string;
  message?: string | null;
}

// #404: erro de VALIDAÇÃO de campo (o tutor digitou um peso fora da faixa, uma nota longa
// demais) não é erro de SISTEMA — `destructive` (vermelho) fica reservado a falha de
// rede/persistência (spec-02 §5, spec-12 §3: "destructive só para erro de sistema"). Aqui o
// mesmo par bg-accent/text-accent-foreground já usado nos chips de seleção (CartoonReasonStep,
// SignUpInvite) vira o "pêssego de atenção" da regra 7 — reaproveita token existente, não cria
// um novo (CLAUDE.md regra 5).
export function FieldError({ testID, message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <Text testID={testID} className="self-start rounded-full bg-accent px-3 py-1 text-xs text-accent-foreground">
      {message}
    </Text>
  );
}
