import { AsyncLocalStorage } from "node:async_hooks";

export interface TenantContextStore {
  userId: string;
  companyId: string | null;
}

export const tenantContextStorage = new AsyncLocalStorage<TenantContextStore>();

export function getTenantContext(): TenantContextStore | undefined {
  return tenantContextStorage.getStore();
}
