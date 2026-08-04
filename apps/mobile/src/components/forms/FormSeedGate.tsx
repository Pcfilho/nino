import type { ReactNode } from 'react';

import { Banner, Loading, Screen } from '@/components/ui';

import type { FormScreenIds } from './ids';

export interface FormSeedGateProps {
  ids: FormScreenIds;
  /**
   * A semente está EM MÃOS (ou não é necessária)? Enquanto for `false`, o formulário não monta —
   * e o que não monta não semeia `useState` com o dado errado.
   *
   * É a garantia que `navegacao.md` §4 documenta, e ela não é a mesma nas seis telas: nas cinco
   * de saúde, montar com a query em voo faz o `useEffect` de sincronização sobrescrever o que o
   * tutor já digitou (uma data de vacina, um peso); no `PetProfileForm`, cujo contrato de params
   * é VAZIO, o modo (criar × editar) É o estado da query — montar cedo nasce em "criar" e salvar
   * cria um SEGUNDO pet.
   */
  seeded: boolean;
  /** A busca ainda está em voo. `false` junto de `seeded` falso = semente que não existe. */
  loading: boolean;
  /** Copy já resolvida do erro de sistema desta tela. O portão não chama `t()` por ninguém. */
  message: string;
  children: ReactNode;
}

/**
 * O portão de semente das seis telas de formulário do #404 (`navegacao.md` §4).
 *
 * Ele existe porque o ramo "carregando / não encontrado" estava copiado cinco vezes, diferindo só
 * no testID e na chave de i18n — e ramo copiado é ramo que uma tela nova esquece. Renderiza o
 * MESMO `Screen variant="form"` do ramo de conteúdo (§8 regra 2: uma tela, um shell), sem rodapé:
 * não há o que salvar antes de o formulário existir.
 */
export function FormSeedGate({ ids, seeded, loading, message, children }: FormSeedGateProps) {
  if (seeded) return <>{children}</>;

  return (
    <Screen variant="form" testID={ids.screen} scrollTestID={ids.scroll}>
      {loading ? (
        <Loading testID={ids.loading} />
      ) : (
        // §8 regra 3: erro é `Banner`, nunca `<Text>` solto. O vermelho continua sendo o do erro
        // de SISTEMA (a borda `destructive` do tom `error`) — o pêssego de atenção é do erro de
        // CAMPO, e é o `FieldError` dentro do `TextField` que o carrega.
        <Banner tone="error" testID={ids.notFound} message={message} />
      )}
    </Screen>
  );
}
