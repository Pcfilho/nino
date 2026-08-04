import AsyncStorage from '@react-native-async-storage/async-storage';

import { dismissSignupInvite, isSignupInviteDismissed, resetSignupInvite } from './signupInvite';

// #347 — "convite recusável, sem pressão" (spec-06 §9.6). A recusa PERSISTE: se ela valesse só
// para a sessão, o cartão voltaria inteiro na próxima abertura e o convite viraria insistência.
describe('signupInvite (#347)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('começa sem recusa: o convite aparece na primeira volta', async () => {
    await expect(isSignupInviteDismissed()).resolves.toBe(false);
  });

  it('recusa persiste entre aberturas', async () => {
    await dismissSignupInvite();
    await expect(isSignupInviteDismissed()).resolves.toBe(true);
  });

  it('recusar duas vezes é idempotente', async () => {
    await dismissSignupInvite();
    await dismissSignupInvite();
    await expect(isSignupInviteDismissed()).resolves.toBe(true);
  });

  it('reset devolve o convite (logout/limpeza de conta)', async () => {
    await dismissSignupInvite();
    await resetSignupInvite();
    await expect(isSignupInviteDismissed()).resolves.toBe(false);
  });

  it('storage quebrado degrada pra "convite aparece", nunca pra exceção', async () => {
    const getItem = jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValueOnce(new Error('storage off'));
    const setItem = jest
      .spyOn(AsyncStorage, 'setItem')
      .mockRejectedValueOnce(new Error('storage off'));

    await expect(isSignupInviteDismissed()).resolves.toBe(false);
    await expect(dismissSignupInvite()).resolves.toBeUndefined();

    getItem.mockRestore();
    setItem.mockRestore();
  });
});
