import { redirect } from 'next/navigation';

import { APPLE_STANDARD_EULA_URL } from '@/content/legal';

export default function SubscriptionTermsPage(): never {
  redirect(APPLE_STANDARD_EULA_URL);
}
