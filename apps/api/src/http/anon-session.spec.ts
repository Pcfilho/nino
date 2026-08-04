import { ANON_SESSION_HEADER } from '@nino/shared';

import { anonSessionIdLogProps } from './anon-session';

describe('anonSessionIdLogProps', () => {
  it('extrai a anon_session_id do header (nome já normalizado em minúsculo pelo Node)', () => {
    expect(anonSessionIdLogProps({ headers: { [ANON_SESSION_HEADER]: 'anon-abc' } })).toEqual({
      anonSessionId: 'anon-abc',
    });
  });

  it('devolve objeto vazio quando o header não veio', () => {
    expect(anonSessionIdLogProps({ headers: {} })).toEqual({});
    expect(anonSessionIdLogProps({})).toEqual({});
  });

  it('devolve objeto vazio para header vazio ou array vazio', () => {
    expect(anonSessionIdLogProps({ headers: { [ANON_SESSION_HEADER]: '' } })).toEqual({});
    expect(anonSessionIdLogProps({ headers: { [ANON_SESSION_HEADER]: [] } })).toEqual({});
  });

  it('usa a primeira ocorrência quando o header repete (Node entrega array)', () => {
    expect(
      anonSessionIdLogProps({ headers: { [ANON_SESSION_HEADER]: ['anon-1', 'anon-2'] } }),
    ).toEqual({ anonSessionId: 'anon-1' });
  });

  // Trava de privacidade da #403: um request real carrega Authorization, cookie e outros headers
  // sensíveis lado a lado com o de sessão. Esta cerca prova o ARGUMENTO de saída inteiro — não
  // que "uma função rodou" — então um refactor ingênuo que trocasse a extração por
  // `(req) => req.headers` (vazando tudo pro log do Cloud Run) fica vermelho aqui.
  it('nunca devolve nada além de anonSessionId, mesmo com headers sensíveis ao lado', () => {
    const result = anonSessionIdLogProps({
      headers: {
        authorization: 'Bearer super-secret-clerk-token',
        cookie: 'session=abc123',
        'x-firebase-appcheck': 'app-check-token',
        [ANON_SESSION_HEADER]: 'anon-real-session',
      },
    });

    expect(result).toEqual({ anonSessionId: 'anon-real-session' });
    expect(Object.keys(result)).toEqual(['anonSessionId']);
    expect(JSON.stringify(result)).not.toContain('super-secret-clerk-token');
    expect(JSON.stringify(result)).not.toContain('session=abc123');
  });
});
