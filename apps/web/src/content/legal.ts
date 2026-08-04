export const LEGAL_CONTROLLER_NAME = 'Paulo Barroso';
export const LEGAL_CONTACT_EMAIL = 'paulo.dev.85@gmail.com';
export const LEGAL_LAST_UPDATED = '22 de julho de 2026';
export const APPLE_STANDARD_EULA_URL =
  'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export const DATA_OPERATORS = [
  {
    name: 'Google (Gemini / Nano Banana)',
    purpose: 'recebe a foto do pet para análise e geração do cartoon',
  },
  {
    name: 'Recraft',
    purpose: 'recebe a imagem gerada para realizar o recorte do fundo',
  },
  {
    name: 'Anthropic',
    purpose: 'processa conversas do Dr. Pet ancoradas nos registros de saúde',
  },
  {
    name: 'Google Cloud Storage',
    purpose: 'armazena cartoons, sets de expressões e anexos médicos',
  },
  {
    name: 'Clerk',
    purpose: 'processa e-mail, identidade e autenticação da conta',
  },
  {
    name: 'RevenueCat',
    purpose: 'processa compras e o estado da assinatura',
  },
  {
    name: 'PostHog',
    purpose: 'processa eventos de uso e analytics, sem receber a foto do pet',
  },
  {
    name: 'Sentry',
    purpose: 'processa relatórios de falha e diagnóstico, sem receber a foto do pet',
  },
  {
    name: 'Firebase App Check',
    purpose: 'processa sinais de atestação do app e do aparelho',
  },
] as const;

export const RETENTION_RULES = [
  {
    data: 'Foto original do pet',
    period:
      'o titular pode solicitar a eliminação ao concluir a geração; em caso de falha que exija reprocessamento, a retenção tem teto de 7 dias',
  },
  {
    data: 'Cartoon e set de expressões',
    period: 'enquanto a conta existir',
  },
  {
    data: 'Anexos de registros médicos',
    period: 'enquanto a conta existir',
  },
  {
    data: 'Dados vinculados à conta após pedido de exclusão',
    period: 'eliminados em até 30 dias, por atendimento manual solicitado pelo e-mail de contato',
  },
  {
    data: 'Analytics e relatórios de falha',
    period: 'conforme a retenção de PostHog e Sentry, sem a foto do pet',
  },
] as const;

if (
  process.env.VERCEL_ENV === 'production' &&
  LEGAL_CONTROLLER_NAME.startsWith('{{')
) {
  throw new Error(
    'Production deploy blocked: replace LEGAL_CONTROLLER_NAME with the controller legal name',
  );
}
