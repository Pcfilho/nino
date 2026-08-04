// Andaime das seis telas de formulário do #404 (`padroes-de-tela.md` §3/§6, `navegacao.md` §4).
// Mora fora de `components/ui` de propósito: `ui` é o design system (primitivos que qualquer tela
// compõe), e isto aqui é a composição já feita de UM tipo de tela — o portão de semente e o
// rodapé que só existem porque as seis são a mesma tela com campos diferentes.

export { FormField, type FormFieldProps } from './FormField';
export { FormLayout, type FormLayoutProps } from './FormLayout';
export { FormSeedGate, type FormSeedGateProps } from './FormSeedGate';
export { type FormScreenIds } from './ids';
