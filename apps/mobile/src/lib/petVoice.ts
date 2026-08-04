export type PetVoiceVariant = 'firstPerson' | 'thirdPerson';

export function petVoiceKey(baseKey: string, enabled: boolean): string {
  const variant: PetVoiceVariant = enabled ? 'firstPerson' : 'thirdPerson';
  return `${baseKey}.${variant}`;
}
