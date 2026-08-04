import { petVoiceKey } from './petVoice';

describe('petVoiceKey', () => {
  it('usa terceira pessoa por padrão e primeira pessoa quando habilitada', () => {
    expect(petVoiceKey('medications.reminderTitle', false)).toBe(
      'medications.reminderTitle.thirdPerson'
    );
    expect(petVoiceKey('medications.reminderTitle', true)).toBe(
      'medications.reminderTitle.firstPerson'
    );
  });
});
