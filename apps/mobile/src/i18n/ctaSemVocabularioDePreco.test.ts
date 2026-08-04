import { resources } from './resources';

// ============================================================================================
// #386 · spec-01 §4a — O CTA DO PICO PÓS-REVEAL NÃO PODE LER COMO COBRANÇA.
//
// O gate do Paulo (2026-07-22) reprovou "Ver o plano do {{name}}" com a frase mais dura que uma
// copy pode receber: "eu que sou o dono do app não tenho certeza do que significa quando leio".
// O diagnóstico: num app COM PAYWALL, "plano" lê como plano de ASSINATURA — e o destino deste
// CTA (`/plan`) tinha `/paywall` como botão seguinte, o que CONFIRMAVA a leitura errada em vez de
// desfazê-la.
//
// #375 matou aquela aresta, e a cerca NÃO cai junto: o app continua tendo assinatura, então
// "plano" continua ambíguo no botão. O que caducou foi o agravante, não o defeito. No pico emocional pós-reveal, a superfície mais cara do funil, o único CTA laranja
// da tela parecia cobrança.
//
// POR QUE A CERCA PROÍBE A PALAVRA EM VEZ DE FIXAR A FRASE. Fixar a string ("toBe('Ver o que eu
// posso fazer pelo {{name}}')") faria a cerca quebrar em toda melhoria legítima de copy, e o
// reflexo de quem vê isso é atualizar a string do teste — o que também aceitaria a volta de
// "plano" sem ninguém perceber. O que precisa não voltar é o VOCABULÁRIO, e a lista abaixo é
// pequena e nomeada, não um sinônimo-detector.
//
// ESCOPO: só o CTA do reveal. `plan.title` ("O plano de cuidado do {{name}}") continua dizendo
// "plano" de propósito — LÁ a palavra vem com "de cuidado" e a tela inteira desambigua. A
// ambiguidade só existe no botão, onde não há contexto nenhum além das cinco palavras.
// ============================================================================================

// CUIDADO COM "pro" EM PORTUGUÊS, e isto é medido, não teórico: "pro" é contração de "para o" e
// é o registro coloquial que este app usa DE PROPÓSITO — hoje `resources.ts` tem "Desbloqueie
// tudo pro {{name}}", "Cartoon próprio pro 2º pet", "Dia livre pro carinho". Um `\bpro\b/i` aqui
// reprovaria "Ver o que eu posso fazer PRO {{name}}", que é a mesma copy aprovada com uma troca
// coloquial idêntica em sentido, e o editor de copy veria um teste vermelho acusando "vocabulário
// de preço" numa frase sem preço nenhum. Cerca que reprova o certo é cerca que ensina a desligar
// cerca. O que interessa da marca é "Nino Pro", que se pega com case-sensitive.
const VOCABULARIO_DE_PRECO = {
  pt: [/\b(plano|planos|assinatura|assinar|premium)\b/i, /\bNino Pro\b/],
  // Em inglês é pior: em app store, "plan" É o vocabulário de assinatura. E "pro" em inglês não
  // tem a contração, então entra normalmente.
  en: [/\b(plan|plans|subscription|subscribe|premium|pro)\b/i],
} as const;

const LOCALES = Object.keys(resources) as (keyof typeof resources)[];

describe('CTA do plano no reveal não usa vocabulário de preço (#386, spec-01 §4a)', () => {
  // `Object.keys`, não a lista na mão: um terceiro idioma passa a ser coberto ao nascer, em vez
  // de entrar sem cerca e ninguém perceber.
  it.each(LOCALES)('%s', (locale) => {
    const cta = resources[locale].translation.reveal.planCta;

    // CONTROLE POSITIVO. A chave sumir não é o risco (aí `not.toMatch` recebe `undefined` e
    // LANÇA, então a cerca fica vermelha sozinha). O risco é a copy virar genérica: sem o nome
    // do pet ela deixa de ser sobre ele e volta a ser rótulo de sistema, que é metade do defeito
    // que o Paulo apontou.
    expect(typeof cta).toBe('string');
    expect(cta).toContain('{{name}}');

    for (const proibido of VOCABULARIO_DE_PRECO[locale]) {
      expect(cta).not.toMatch(proibido);
    }
  });

  // A contraprova de que o regex acima MORDE. Sem esta linha, um regex quebrado (grupo vazio,
  // escape errado, flag faltando) deixaria a cerca verde para sempre — e o teste de cima seria
  // uma afirmação sobre nada.
  it('o regex reprova a copy que o Paulo reprovou', () => {
    expect('Ver o plano do {{name}}').toMatch(VOCABULARIO_DE_PRECO.pt[0]);
    expect("See {{name}}'s plan").toMatch(VOCABULARIO_DE_PRECO.en[0]);
    expect('Conhecer o Nino Pro').toMatch(VOCABULARIO_DE_PRECO.pt[1]);
  });

  // A outra metade da contraprova, e ela vale tanto quanto a de cima: cerca que reprova copy
  // LEGÍTIMA é pior que cerca ausente, porque treina o time a mexer no teste em vez de na copy.
  it('o regex NÃO reprova o coloquial "pro" (contração de "para o"), que é a voz do app', () => {
    for (const legitima of [
      'Ver o que eu posso fazer pro {{name}}',
      'Desbloqueie tudo pro {{name}}',
      'Dia livre pro carinho',
    ]) {
      for (const proibido of VOCABULARIO_DE_PRECO.pt) {
        expect(legitima).not.toMatch(proibido);
      }
    }
  });
});
