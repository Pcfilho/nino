import {
  cancelLocalReminder,
  requestPermissions,
  scheduleLocal,
  scheduleLocalReminder,
} from '@/lib/notifications';

export function useNotifications() {
  return { requestPermissions, scheduleLocal, scheduleLocalReminder, cancelLocalReminder };
}
