export interface EntitlementPort {
  isPro(userId: string): Promise<boolean>;
}

export const ENTITLEMENT_PORT = Symbol('ENTITLEMENT_PORT');
