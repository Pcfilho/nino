/** Read-only premium boundary for consumers such as Dr. Pet. Fail closed by contract. */
export interface EntitlementPort {
  isPro(userId: string): Promise<boolean>;
}

export const ENTITLEMENT_PORT = Symbol('ENTITLEMENT_PORT');
