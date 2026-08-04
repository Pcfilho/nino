import {
  cancelLocalReminder,
  requestPermissions,
  scheduleLocal,
  scheduleLocalReminder,
} from '@/lib/notifications';

/**
 * Hook de notificações locais. Reexporta as funções da lib para que telas
 * usem `useNotifications()` em vez de importar a lib direto — ponto de extensão
 * para estado futuro (ex.: status da permissão, lista de agendadas).
 */
export function useNotifications() {
  return { requestPermissions, scheduleLocal, scheduleLocalReminder, cancelLocalReminder };
}
