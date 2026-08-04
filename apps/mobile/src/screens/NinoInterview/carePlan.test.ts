import {
  AGE_BANDS,
  answeredCount,
  buildCarePlan,
  EMPTY_ANSWERS,
  estimatedBirthdate,
  formatWeightKg,
  type InterviewAnswers,
  parseWeightKgInput,
  sizeCategoryFor,
  sizeCategoryForWeightKg,
  VACCINE_STATUSES,
  weightBandLabelKey,
  weightScaleFor,
} from './carePlan';

function answers(patch: Partial<InterviewAnswers> = {}): InterviewAnswers {
  return { ...EMPTY_ANSWERS, ...patch };
}

describe('buildCarePlan (#346, a lei do §10.2: toda pergunta se manifesta no plano)', () => {
  it('devolve os tres itens mesmo sem nenhuma resposta, todos degradados', () => {
    const plan = buildCarePlan(answers());

    expect(plan.map((item) => item.id)).toEqual(['vaccine', 'weight', 'watch']);
    expect(plan.every((item) => item.known)).toBe(false);
    expect(plan.map((item) => item.bodyKeys)).toEqual([
      ['ninoInterview.plan.vaccine.unknown'],
      ['ninoInterview.plan.weight.unknown'],
      ['ninoInterview.plan.watch.unknown'],
    ]);
  });

  it('a idade se manifesta no que acompanhar', () => {
    const plan = buildCarePlan(answers({ ageBand: 'puppy' }));

    expect(plan[2]).toMatchObject({
      id: 'watch',
      known: true,
      bodyKeys: ['ninoInterview.plan.watch.age.puppy'],
    });
  });

  it('a IDADE NAO entra no item de vacina, em nenhuma faixa (cadencia e fala clinica)', () => {
    // A revisao adversarial matou `vaccine.schedule.*`: ele prometia um ritmo de lembrete
    // derivado da idade que nada no app produz. Lembrete de imunizacao so nasce do `nextDueAt`
    // de uma linha ja cadastrada na carteira, e a entrevista nao cadastra linha nenhuma.
    for (const ageBand of AGE_BANDS) {
      const vaccine = buildCarePlan(answers({ ageBand }))[0];

      expect(vaccine.known).toBe(false);
      expect(vaccine.bodyKeys).toEqual(['ninoInterview.plan.vaccine.unknown']);
      expect(vaccine.bodyKeys.join(' ')).not.toMatch(/schedule/);
    }
  });

  it('o status de vacina e a UNICA coisa que alimenta o item de vacina', () => {
    expect(buildCarePlan(answers({ ageBand: 'adult', vaccineStatus: 'behind' }))[0].bodyKeys).toEqual(
      ['ninoInterview.plan.vaccine.status.behind']
    );
    expect(buildCarePlan(answers({ vaccineStatus: 'upToDate' }))[0]).toMatchObject({
      known: true,
      bodyKeys: ['ninoInterview.plan.vaccine.status.upToDate'],
    });
  });

  it('o item de vacina SEMPRE oferece a carteira — respondido ou pulado', () => {
    // A afordancia e a manifestacao do §10.2 na forma que o app CONSEGUE cumprir: uma tela que
    // existe (`/vaccinations`), nao um lembrete prometido.
    expect(buildCarePlan(answers())[0].actionKey).toBe('ninoInterview.plan.vaccine.action');
    for (const vaccineStatus of VACCINE_STATUSES) {
      expect(buildCarePlan(answers({ vaccineStatus }))[0].actionKey).toBe(
        'ninoInterview.plan.vaccine.action'
      );
    }
  });

  it('so o item de vacina tem afordancia; os outros dois sao leitura', () => {
    const plan = buildCarePlan(answers({ ageBand: 'adult', weightBand: 'md', species: 'dog' }));

    expect(plan[1].actionKey).toBeUndefined();
    expect(plan[2].actionKey).toBeUndefined();
  });

  it('o peso se manifesta na faixa ecoada E no porte guardado', () => {
    const plan = buildCarePlan(answers({ weightBand: 'md' }));

    expect(plan[1]).toMatchObject({
      id: 'weight',
      known: true,
      bodyKeys: ['ninoInterview.plan.weight.band', 'ninoInterview.plan.weight.dose'],
    });
  });

  // #peso-digitado: quem digita o numero tem copy PROPRIA (fala de curva, nao de faixa) e o
  // item continua `known` mesmo sem `weightBand` nenhum.
  it('o peso digitado se manifesta com copy propria, sem falar de faixa', () => {
    const plan = buildCarePlan(answers({ weightKg: 12.3 }));

    expect(plan[1]).toMatchObject({
      id: 'weight',
      known: true,
      bodyKeys: ['ninoInterview.plan.weight.exact', 'ninoInterview.plan.weight.exactDose'],
    });
  });

  it('a especie se manifesta no que acompanhar', () => {
    expect(buildCarePlan(answers({ species: 'cat' }))[2].bodyKeys).toEqual([
      'ninoInterview.plan.watch.species.cat',
    ]);
    expect(buildCarePlan(answers({ species: 'dog', ageBand: 'senior' }))[2].bodyKeys).toEqual([
      'ninoInterview.plan.watch.age.senior',
      'ninoInterview.plan.watch.species.dog',
    ]);
  });

  it('pular so uma pergunta degrada so o item dela, nunca o plano inteiro', () => {
    const plan = buildCarePlan(
      answers({ species: 'dog', ageBand: 'adult', vaccineStatus: 'unsure' })
    );

    expect(plan[0].known).toBe(true);
    expect(plan[1].known).toBe(false); // peso pulado
    expect(plan[2].known).toBe(true);
  });
});

describe('escala de peso e porte', () => {
  it('sem especie a escala e NEUTRA, nunca a de cao', () => {
    // Regressao: o caminho degradado e o unico vivo hoje, e nele a especie some se o tutor
    // pular a pergunta. Cair na escala de cao fazia todo dono de gato ver "Ate 10 kg".
    expect(weightScaleFor('cat')).toBe('cat');
    expect(weightScaleFor('dog')).toBe('dog');
    expect(weightScaleFor(null)).toBe('unknown');
  });

  it('a chave do rotulo da faixa e a mesma na pergunta e no plano', () => {
    expect(weightBandLabelKey('cat', 'xs')).toBe('ninoInterview.weight.options.cat.xs');
    expect(weightBandLabelKey(null, 'lg')).toBe('ninoInterview.weight.options.unknown.lg');
  });

  it('mapeia a faixa para o porte persistido', () => {
    expect(sizeCategoryFor('dog', 'xs')).toBe('small');
    expect(sizeCategoryFor('dog', 'sm')).toBe('medium');
    expect(sizeCategoryFor('dog', 'lg')).toBe('large');
    expect(sizeCategoryFor('cat', 'xs')).toBe('small');
    expect(sizeCategoryFor('cat', 'md')).toBe('medium');
    expect(sizeCategoryFor('cat', 'lg')).toBe('large');
    // Escala neutra: o corte sai do kg, nao de um palpite de especie.
    expect(sizeCategoryFor(null, 'xs')).toBe('small');
    expect(sizeCategoryFor(null, 'sm')).toBe('medium');
    expect(sizeCategoryFor(null, 'md')).toBe('large');
    expect(sizeCategoryFor(null, 'lg')).toBe('large');
  });
});

describe('parseWeightKgInput (#peso-digitado)', () => {
  it('aceita virgula OU ponto, e devolve o mesmo numero', () => {
    expect(parseWeightKgInput('8,5')).toBe(8.5);
    expect(parseWeightKgInput('8.5')).toBe(8.5);
  });

  it('apara espaco em volta', () => {
    expect(parseWeightKgInput('  12,3  ')).toBe(12.3);
  });

  it('arredonda a 2 casas (o schema so aceita multiplo de 0.01)', () => {
    expect(parseWeightKgInput('8,567')).toBe(8.57);
  });

  it('rejeita vazio, zero, negativo e acima do teto do contrato (200 kg)', () => {
    expect(parseWeightKgInput('')).toBeNull();
    expect(parseWeightKgInput('   ')).toBeNull();
    expect(parseWeightKgInput('0')).toBeNull();
    expect(parseWeightKgInput('-5')).toBeNull();
    expect(parseWeightKgInput('201')).toBeNull();
  });

  it('rejeita lixo que nao e numero, inclusive um segundo separador', () => {
    expect(parseWeightKgInput('abc')).toBeNull();
    expect(parseWeightKgInput('8,5,3')).toBeNull();
    expect(parseWeightKgInput('8.5,2')).toBeNull();
  });

  it('200 exatos passa (limite inclusivo do contrato)', () => {
    expect(parseWeightKgInput('200')).toBe(200);
  });
});

describe('sizeCategoryForWeightKg (#peso-digitado)', () => {
  it('cao: mesmos cortes da faixa (10/25 kg)', () => {
    expect(sizeCategoryForWeightKg('dog', 10)).toBe('small');
    expect(sizeCategoryForWeightKg('dog', 10.1)).toBe('medium');
    expect(sizeCategoryForWeightKg('dog', 25)).toBe('medium');
    expect(sizeCategoryForWeightKg('dog', 25.1)).toBe('large');
  });

  it('gato: mesmos cortes da faixa (5/7 kg)', () => {
    expect(sizeCategoryForWeightKg('cat', 5)).toBe('small');
    expect(sizeCategoryForWeightKg('cat', 5.1)).toBe('medium');
    expect(sizeCategoryForWeightKg('cat', 7)).toBe('medium');
    expect(sizeCategoryForWeightKg('cat', 7.1)).toBe('large');
  });

  it('escala neutra (sem especie): mesmos cortes da faixa (5/15 kg)', () => {
    expect(sizeCategoryForWeightKg(null, 5)).toBe('small');
    expect(sizeCategoryForWeightKg(null, 15)).toBe('medium');
    expect(sizeCategoryForWeightKg(null, 15.1)).toBe('large');
  });
});

describe('estimatedBirthdate', () => {
  it('volta o meio da faixa etaria, em ISO date', () => {
    const today = new Date('2026-07-25T12:00:00.000Z');

    expect(estimatedBirthdate('puppy', today)).toBe('2026-01-25');
    expect(estimatedBirthdate('young', today)).toBe('2024-07-25');
    expect(estimatedBirthdate('adult', today)).toBe('2021-07-25');
    expect(estimatedBirthdate('senior', today)).toBe('2017-07-25');
  });

  it('nao vira o dia perto da meia-noite (a data e local, nunca lida em UTC)', () => {
    // 25/07 as 23h30 no horario LOCAL. Com `toISOString()` isso viraria 26/07 em UTC-3.
    const lateNight = new Date(2026, 6, 25, 23, 30, 0);

    expect(estimatedBirthdate('adult', lateNight)).toBe('2021-07-25');
    expect(estimatedBirthdate('puppy', lateNight)).toBe('2026-01-25');
  });

  it('grampeia o dia no fim do mes de destino em vez de transbordar', () => {
    // 31/08 menos 6 meses cai em fevereiro, que nao tem dia 31: `setMonth` cru daria 03/03.
    expect(estimatedBirthdate('puppy', new Date(2026, 7, 31, 12, 0, 0))).toBe('2026-02-28');
    // Mesmo caso caindo num fevereiro bissexto.
    expect(estimatedBirthdate('puppy', new Date(2024, 7, 31, 12, 0, 0))).toBe('2024-02-29');
  });

  it('nao muta a data recebida', () => {
    const today = new Date('2026-07-25T12:00:00.000Z');
    estimatedBirthdate('senior', today);

    expect(today.toISOString()).toBe('2026-07-25T12:00:00.000Z');
  });
});

describe('answeredCount', () => {
  it('conta so o que o tutor respondeu', () => {
    expect(answeredCount(answers())).toBe(0);
    expect(answeredCount(answers({ ageBand: 'adult' }))).toBe(1);
    expect(
      answeredCount(answers({ ageBand: 'adult', weightBand: 'sm', vaccineStatus: 'unsure' }))
    ).toBe(3);
  });

  it('peso digitado conta como resposta, igual a faixa (os dois sao mutuamente exclusivos)', () => {
    expect(answeredCount(answers({ weightKg: 8.5 }))).toBe(1);
    expect(
      answeredCount(answers({ ageBand: 'adult', weightKg: 8.5, vaccineStatus: 'unsure' }))
    ).toBe(3);
  });

  it('nao conta a especie que veio da vision, so a que o tutor respondeu', () => {
    // Caminho normal: a vision preencheu a especie e o tutor pulou tudo. Contar seria inflar.
    expect(answeredCount(answers({ species: 'dog' }))).toBe(0);
    // Caminho degradado: o Nino perguntou e ele respondeu.
    expect(answeredCount(answers({ species: 'dog' }), true)).toBe(1);
  });
});

describe('formatWeightKg (#peso-digitado)', () => {
  // CERCA: quem digita "8,5" tem que ler "8,5" de volta. O ida-e-volta com `parseWeightKgInput` é
  // a asserção que importa — formatar e reparsear tem que devolver o mesmo número, senão a tela
  // mente sobre o que foi gravado.
  it('devolve vírgula em pt e ponto no resto', () => {
    expect(formatWeightKg(8.5, 'pt-BR')).toBe('8,5');
    expect(formatWeightKg(8.5, 'pt')).toBe('8,5');
    expect(formatWeightKg(8.5, 'en-US')).toBe('8.5');
  });

  it('ida e volta: o que o tutor digitou é o que ele lê', () => {
    const digitado = '12,3';
    const guardado = parseWeightKgInput(digitado);
    expect(guardado).toBe(12.3);
    expect(formatWeightKg(guardado!, 'pt-BR')).toBe(digitado);
  });

  it('inteiro não ganha separador à toa', () => {
    expect(formatWeightKg(12, 'pt-BR')).toBe('12');
  });
});
