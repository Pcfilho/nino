import { NINO_POSES } from '@nino/shared';
import { render } from '@testing-library/react-native';

import '@/i18n';
import { NinoMascot } from './NinoMascot';

describe('NinoMascot (#223 — mascote real, substitui o placeholder geométrico)', () => {
  it('renderiza o mascote com accessibilityLabel "Nino"', async () => {
    const { getByLabelText } = await render(<NinoMascot />);
    expect(getByLabelText('Nino')).toBeTruthy();
  });


  it('toda NinoPose tem asset próprio — as fontes são distintas entre si (12 desde o #262)', async () => {
    const sources: string[] = [];
    for (const pose of NINO_POSES) {
      const { getByLabelText } = await render(<NinoMascot pose={pose} />);
      sources.push(JSON.stringify(getByLabelText('Nino').props.source));
    }

    expect(new Set(sources).size).toBe(NINO_POSES.length);
  });
});
