/**
 * Os testIDs de uma tela de formulário, declarados num lugar só.
 *
 * Bundle EXPLÍCITO em vez de derivação por prefixo porque os seis nomes não seguem um padrão
 * único (`vaccination-form-*` × `medical-record-*` × `weight-entry-*` × `weight-save`): derivar
 * renomearia testIDs que os testes e o QA já usam, e esta é uma extração de composição, não uma
 * renomeação de contrato. O tipo é o que impede um ramo (loading, não-encontrado, conteúdo) de
 * nascer sem o seu.
 */
export interface FormScreenIds {
  /** SafeArea da tela. O MESMO nos três ramos — §8 regra 2: uma tela, um `Screen`. */
  screen: string;
  scroll: string;
  /** Espera da semente. */
  loading: string;
  /** Semente pedida e ausente: erro de sistema, nunca um formulário vazio. */
  notFound: string;
  /** Container do conteúdo rolável — é por ele que os testes provam "o formulário não montou". */
  form: string;
  /** Falha de rede/persistência ao salvar. */
  error: string;
  save: string;
}
