import { NINO_POSES } from '@nino/shared';
import { render } from '@testing-library/react-native';

import '@/i18n';
import { NinoMascot } from './NinoMascot';

describe('NinoMascot (#223 — mascote real, substitui o placeholder geométrico)', () => {
  it('renderiza o mascote com accessibilityLabel "Nino"', async () => {
    const { getByLabelText } = await render(<NinoMascot />);
    expect(getByLabelText('Nino')).toBeTruthy();
  });

  // O teste de `archetype` saiu na #337 junto com a prop. Ela era vestigial: declarada na
  // interface e nunca lida no corpo do componente, sobrevivente dos cards de arquétipo cortados
  // no #300. O teste afirmava só que passá-la não quebrava, o que deixou de ser afirmável.

  // Substitui os dois testes por-trio que existiam aqui (expressões #223 e reactions
  // #296/#297): ambos comparavam `new Set` de OBJETOS, então passavam mesmo com dois
  // requires apontando pro mesmo arquivo — afirmavam cobertura que não tinham.
  it('toda NinoPose tem asset próprio — as fontes são distintas entre si (12 desde o #262)', async () => {
    // `props.source` é um objeto novo a cada render, então `new Set(objetos)` compara
    // REFERÊNCIA e nunca falha — era por isso que os testes por-trio aqui passavam mesmo
    // com dois requires apontando pro mesmo arquivo. Comparar a fonte serializada é o que
    // torna a asserção capaz de reprovar. Cobre todas de uma vez e cresce com NINO_POSES —
    // foi esta cerca que pegou `concerned`/`sleeping`/`sleeping-zzz` faltando no mapa de
    // assets antes do #262 completar a fiação: chave ausente em `MASCOT_SOURCES` devolve
    // `undefined` em silêncio, e três `undefined` colapsam no mesmo slot do `Set`.
    const sources: string[] = [];
    for (const pose of NINO_POSES) {
      const { getByLabelText } = await render(<NinoMascot pose={pose} />);
      sources.push(JSON.stringify(getByLabelText('Nino').props.source));
    }

    expect(new Set(sources).size).toBe(NINO_POSES.length);
  });
});
