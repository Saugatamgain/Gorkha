import {
  AdminAuditLog,
  AdvancedSettings,
  ApiProvider,
  BoostOrder,
  CouponCode,
  PaymentMethodsConfig,
  PaymentRequest,
  SiteSettings,
  SmmService,
  SupportTicket,
  UserAccount,
  WalletTransaction,
} from "../types";

export interface LocalAdminWorkspace {
  users: UserAccount[];
  orders: BoostOrder[];
  transactions: WalletTransaction[];
  paymentRequests: PaymentRequest[];
  tickets: SupportTicket[];
  providers: ApiProvider[];
  coupons: CouponCode[];
  adminLogs: AdminAuditLog[];
  customServices: SmmService[];
  siteSettings?: SiteSettings;
  advancedSettings?: AdvancedSettings;
  paymentConfig?: PaymentMethodsConfig;
}

export const EMPTY_LOCAL_WORKSPACE: LocalAdminWorkspace = {
  users: [],
  orders: [],
  transactions: [],
  paymentRequests: [],
  tickets: [],
  providers: [],
  coupons: [],
  adminLogs: [],
  customServices: [],
};

export type LocalWorkspaceMutator = (
  updater: (prev: LocalAdminWorkspace) => LocalAdminWorkspace
) => Promise<void>;

export async function fetchLocalWorkspace(
  token: string
): Promise<LocalAdminWorkspace> {
  const res = await fetch("/api/admin/workspace", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("Unable to load local admin workspace.");
  }
  const data = (await res.json()) as { workspace?: Partial<LocalAdminWorkspace> | null };
  return {
    ...EMPTY_LOCAL_WORKSPACE,
    ...(data.workspace || {}),
  };
}

export async function saveLocalWorkspace(
  token: string,
  workspace: LocalAdminWorkspace
): Promise<void> {
  const res = await fetch("/api/admin/workspace", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(workspace),
  });
  if (!res.ok) {
    throw new Error("Unable to save local admin workspace.");
  }
}
