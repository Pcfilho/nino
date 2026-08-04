import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearPendingGeneration,
  getPendingGeneration,
  markGenerationPending,
} from './pendingGeneration';

const PENDING_KEY = 'nino_pending_generation_v1';

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('guarda o jobId do job em voo e devolve na abertura seguinte', async () => {
  await markGenerationPending('job-1');

  await expect(getPendingGeneration()).resolves.toEqual({
    jobId: 'job-1',
    startedAt: expect.any(String),
  });
});

it('remarcar o MESMO job preserva o startedAt (retomada não reinicia o relógio)', async () => {
  await markGenerationPending('job-1');
  const first = await getPendingGeneration();

  await markGenerationPending('job-1');

  await expect(getPendingGeneration()).resolves.toEqual(first);
});

it('marcar um job novo substitui o anterior', async () => {
  await markGenerationPending('job-1');
  await markGenerationPending('job-2');

  await expect(getPendingGeneration()).resolves.toMatchObject({ jobId: 'job-2' });
});

it('clear apaga a chave: nada a retomar na próxima abertura', async () => {
  await markGenerationPending('job-1');

  await clearPendingGeneration();

  await expect(getPendingGeneration()).resolves.toBeNull();
  await expect(AsyncStorage.getItem(PENDING_KEY)).resolves.toBeNull();
});

it('ignora marcador corrompido ou sem jobId em vez de lançar', async () => {
  await AsyncStorage.setItem(PENDING_KEY, 'não é json');
  await expect(getPendingGeneration()).resolves.toBeNull();

  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ startedAt: 'x' }));
  await expect(getPendingGeneration()).resolves.toBeNull();
});

it('não grava marcador para jobId vazio', async () => {
  await markGenerationPending('');

  await expect(AsyncStorage.getItem(PENDING_KEY)).resolves.toBeNull();
});
