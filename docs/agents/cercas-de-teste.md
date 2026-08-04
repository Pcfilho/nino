# Cercas de teste — o que este repo aceita como prova

> Uma **cerca** é um teste que impede um defeito específico de voltar. Teste que passa dos dois
> jeitos não é cerca, é teatro. Este doc guarda os modos de falha que já nos custaram caro, com o
> **caso concreto** e o **comando que verifica** — regra sem caso é abstração, e *gotcha que não
> diz como se verifica é anedota*.

---

## O critério base

Antes de mergear, toda cerca nova passa por isto:

```bash
# 1. reverta APENAS a mudança de código (não o teste)
# 2. rode o teste
# 3. ele tem que ficar VERMELHO
# 4. restaure
```

Se ele continua verde, ele não prova o que você acha que prova.

**Este critério é necessário e NÃO é suficiente.** O resto deste doc é sobre o ponto cego dele.

---

## O ponto cego: mock que apaga a dependência apaga o defeito junto

**Descoberto na #371 (2026-07-25), e é o gotcha mais caro que achamos até hoje — porque ele
derrota o próprio critério acima.**

### O caso concreto

A saída da captura (`app/capture.tsx`) decide para onde mandar o tutor anônimo consultando
`useAnonReturn`, que lê o disco (cartoon salvo? job em voo?). O teste mockava assim:

```ts
const mockAnonReturnState = { resolving: false, destination: '/onboarding' };
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: (..._args: unknown[]) => mockAnonReturnState,
}));
```

Seis cercas foram escritas em cima disso. **Todas as seis passaram no critério base** — revertendo
o código, cada uma ficava vermelha. E mesmo assim elas não cobriam **nenhum** dos três defeitos
reais que o review adversarial encontrou depois:

1. **Destino congelado.** O hook real lê o disco **uma vez, na montagem**, e o `enabled` daquela
   tela nunca mudava — então o destino envelhecia durante a sessão. Caso medido: o tutor revela (o
   cartoon vai pro disco), toca "Refazer foto" (o **arquivo fica lá**, só sai da tela) e sai —
   caindo no welcome **com um cartoon salvo**, que é o vazamento que a #347 existe para fechar.
2. **Laço de um pulo.** O destino `/anon-home` empilha `/capture` sozinho quando há job em voo, e
   o guard cobria só o laço direto.
3. **Ausência nos estados degradados**, incluindo as paredes de cota.

### Por que o mock escondeu tudo

O mock devolvia **um objeto já resolvido e imutável**. Com ele:

- não existe "ler na montagem" versus "ler no toque" — as duas coisas dão o mesmo resultado;
- não existe janela de `resolving` — ela já veio `false`;
- o parâmetro `enabled` era descartado (`..._args`), então nada podia depender dele.

Ou seja: **o mock materializou o desenho em que o autor já acreditava.** Os testes provaram que o
`if/else` estava certo — e o `if/else` estava mesmo certo. O defeito não estava ali; estava no
**comportamento temporal da dependência**, que tinha sido mockado para fora.

### A regra derivada

> Quando o defeito plausível está no **comportamento temporal** de uma dependência — *lê na
> montagem ou no toque? re-lê? o `enabled` muda? existe janela de carregamento?* — o mock precisa
> permitir **mudar o estado DEPOIS da montagem**. Um mock que devolve valor fixo prova só o
> desenho em que você já acreditava.

Na prática, isso costuma significar mockar a **função** (chamável, com retorno controlável por
chamada) em vez do **resultado**:

```ts
// ANTES — objeto fixo: freshness, resolving e `enabled` ficam invisíveis
const mockAnonReturnState = { resolving: false, destination: '/onboarding' };

// DEPOIS — função: o teste consegue mudar o disco DEPOIS de a tela montar
const mockResolveDestination = jest.fn(async () => '/onboarding');
```

E aí a cerca que faltava vira possível:

```ts
it('lê o disco no TOQUE, não na montagem', async () => {
  mockResolveDestination.mockResolvedValue('/onboarding');
  const { getByTestId } = await render(<CaptureRoute />);

  // o disco muda DEPOIS da montagem, como quando o reveal salva o cartoon
  mockResolveDestination.mockResolvedValue('/anon-home');
  await press(getByTestId('capture-exit'));

  expect(mockRouterReplace).toHaveBeenCalledWith(
    expect.objectContaining({ pathname: '/anon-home' }),
  );
});
```

### Como se verifica

Duas perguntas, antes de aceitar a suíte:

1. **Liste o que o mock tornou impossível de errar.** Para cada dependência mockada: que
   comportamento dela o mock fixou? Esse comportamento é justamente onde o defeito moraria?
2. **Tente mudar o estado no meio do teste.** Se o mock não permite (valor fixo, `..._args`
   descartado), ele está apagando uma dimensão inteira — e nenhuma cerca daquela suíte cobre essa
   dimensão, por mais vermelhas que fiquem no critério base.

```bash
# Sintoma barato de procurar numa suíte: mock que devolve objeto literal e ignora argumentos
grep -n "jest.mock" -A 3 <arquivo-de-teste> | grep -E "_args|=> \(\{"
```

### O que isto diz sobre o processo

Sem o **review adversarial** a #371 teria mergeado com seis testes verdes e três defeitos vivos,
dois deles no caminho feliz. O gate que segura este repo hoje não é o CI — é a segunda leitura
adversarial. Não é lugar para economizar.

---

## Outros modos de falha já registrados

- **Resolução ingênua de conflito em arquivo compartilhado** apaga o lado do outro com tudo verde
  — `docs/agents/github-workflow.md`, seção de gotchas, e o caso concreto na issue #448.
- **Teste que afirma a aritmética e não o call site** (#284): um teste computava o contraste de
  constantes escritas nele mesmo, então continuaria verde se alguém devolvesse o componente ao
  valor reprovado. Aritmética e call site precisam de **duas** cercas; separadas, cada uma passa
  enquanto o bug volta.
