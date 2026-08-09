import type { ReactNode } from 'react';

import { Screen } from './Screen';

export interface FormScreenProps {
  testID?: string;
  children: ReactNode;
  footer?: ReactNode;
  scrollTestID?: string;
}

export function FormScreen(props: FormScreenProps) {
  return <Screen variant="form" {...props} />;
}
