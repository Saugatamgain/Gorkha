import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, CheckCircle2, KeyRound } from "lucide-react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  AdminAuditLog,
  AdminSection,
  AdvancedSettings,
  ApiProvider,
  BoostOrder,
  CouponCode,
  CurrencyCode,
  PaymentMethodsConfig,
  PaymentRequest,
  SiteSettings,
  SmmService,
  SupportTicket,
  UserAccount,
  WalletTransaction,
} from "../types";
import {
  EMPTY_LOCAL_WORKSPACE,
  fetchLocalWorkspace,
  LocalAdminWorkspace,
  LocalWorkspaceMutator,
  saveLocalWorkspace,
} from "../utils/adminLocalStore";
import { formatMoney } from "../utils/currency";
import { AdminCoreModules } from "./admin/AdminCoreModules";
import { AdminOpsModules } from "./admin/AdminOpsModules";
import { AdminSystemModules } from "./admin/AdminSystemModules";

interface AdminPanelViewProps {
  section: AdminSection;
  onChangeSection: (section: AdminSection) => void;
  adminUser: UserAccount;
  adminToken: string;
  adminUsername: string;
  cloudSyncEnabled: boolean;
  onConnectCloudSync?: () => void;
  onTokenRotated?: (token: string, username: string) => void;
  services: SmmService[];
  siteSettings: SiteSettings;
  advancedSettings: AdvancedSettings;
  paymentConfig: PaymentMethodsConfig;
  currency: CurrencyCode;
  onNotice: (msg: string) => void;
  onLockAdmin?: () => void;
}

export const ADMIN_TABS: Array<{ id: AdminSection; label: string }> = [
  { id: "dashboard", label: "1. Dashboard" },
  { id: "users", label: "2. Users" },
  { id: "services", label: "3. Services" },
  { id: "orders", label: "4. Orders" },
  { id: "api", label: "5. API Key Connect" },
  { id: "payments", label: "6. Payments" },
  { id: "support", label: "7. Support" },
  { id: "website", label: "8. Website" },
  { id: "security", label: "9. Security" },
  { id: "advanced", label: "10. Advanced" },
];

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  section,
  onChangeSection,
  adminUser,
  adminToken,
  adminUsername,
  cloudSyncEnabled,
  onConnectCloudSync,
  onTokenRotated,
  services,
  siteSettings,
  advancedSettings,
  paymentConfig,
  currency,
  onNotice,
  onLockAdmin,
}) => {

  // Cloud Firestore state
  const [cloudUsers, setCloudUsers] = useState<UserAccount[]>([]);
  const [cloudOrders, setCloudOrders] = useState<BoostOrder[]>([]);
  const [cloudTransactions, setCloudTransactions] = useState<WalletTransaction[]>([]);
  const [cloudPaymentRequests, setCloudPaymentRequests] = useState<PaymentRequest[]>([]);
  const [cloudTickets, setCloudTickets] = useState<SupportTicket[]>([]);
  const [cloudProviders, setCloudProviders] = useState<ApiProvider[]>([]);
  const [cloudCoupons, setCloudCoupons] = useState<CouponCode[]>([]);
  const [cloudAdminLogs, setCloudAdminLogs] = useState<AdminAuditLog[]>([]);

  // Server-backed payment requests queue (visible in both Username/Password & Cloud Sync modes)
  const [serverPaymentRequests, setServerPaymentRequests] = useState<PaymentRequest[]>([]);

  const refreshServerPayments = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await fetch("/api/admin/payment-requests", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { requests?: PaymentRequest[] };
      if (Array.isArray(data.requests)) {
        setServerPaymentRequests(data.requests);
      }
    } catch {
      // Ignore transient network errors during background poll
    }
  }, [adminToken]);

  useEffect(() => {
    if (!adminToken) return;
    refreshServerPayments();
    const timer = setInterval(refreshServerPayments, 12_000);
    return () => clearInterval(timer);
  }, [adminToken, refreshServerPayments]);

  // Local server-backed workspace (active when opened with Username & Password without Google login)
  const [localWorkspace, setLocalWorkspace] = useState<LocalAdminWorkspace>(
    EMPTY_LOCAL_WORKSPACE
  );
  const localRef = useRef<LocalAdminWorkspace>(EMPTY_LOCAL_WORKSPACE);
  localRef.current = localWorkspace;

  useEffect(() => {
    if (cloudSyncEnabled || !adminToken) return;
    let cancelled = false;
    fetchLocalWorkspace(adminToken)
      .then((ws) => {
        if (!cancelled) {
          setLocalWorkspace(ws);
        }
      })
      .catch(() => {
        // Starts cleanly with empty local workspace
      });
    return () => {
      cancelled = true;
    };
  }, [cloudSyncEnabled, adminToken]);

  useEffect(() => {
    if (!cloudSyncEnabled) {
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, "users"), orderBy("createdAt", "desc"), limit(200)),
        (snap) => {
          setCloudUsers(snap.docs.map((d) => d.data() as UserAccount));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "users")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(200)),
        (snap) => {
          setCloudOrders(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BoostOrder, "id">) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "orders")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "transactions"), orderBy("createdAt", "desc"), limit(200)),
        (snap) => {
          setCloudTransactions(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<WalletTransaction, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "transactions")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "payment_requests"), orderBy("createdAt", "desc"), limit(100)),
        (snap) => {
          setCloudPaymentRequests(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PaymentRequest, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "payment_requests")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "support_tickets"), orderBy("updatedAt", "desc"), limit(100)),
        (snap) => {
          setCloudTickets(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SupportTicket, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "support_tickets")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "api_providers"), orderBy("createdAt", "desc"), limit(50)),
        (snap) => {
          setCloudProviders(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ApiProvider, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "api_providers")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "coupons"), orderBy("createdAt", "desc"), limit(50)),
        (snap) => {
          setCloudCoupons(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CouponCode, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "coupons")
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "admin_logs"), orderBy("createdAt", "desc"), limit(80)),
        (snap) => {
          setCloudAdminLogs(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AdminAuditLog, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "admin_logs")
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [cloudSyncEnabled]);

  const mutateLocal: LocalWorkspaceMutator = useCallback(
    async (updater) => {
      const next = updater(localRef.current);
      localRef.current = next;
      setLocalWorkspace(next);
      if (adminToken) {
        await saveLocalWorkspace(adminToken, next);
      }
    },
    [adminToken]
  );

  const handleLogAction = useCallback(
    async (action: string, target: string, details: string) => {
      if (!cloudSyncEnabled) {
        await mutateLocal((prev) => ({
          ...prev,
          adminLogs: [
            {
              id: `log_${Date.now().toString(36)}`,
              adminUid: adminUser.uid,
              adminEmail: adminUsername || adminUser.email,
              action: action.slice(0, 100),
              target: target.slice(0, 160),
              details: details.slice(0, 400),
              ipAddress: "Admin Password Session",
              createdAt: new Date().toISOString(),
            },
            ...prev.adminLogs.slice(0, 99),
          ],
        }));
        return;
      }
      try {
        const logRef = doc(collection(db, "admin_logs"));
        await setDoc(logRef, {
          adminUid: adminUser.uid,
          adminEmail: adminUser.email,
          action: action.slice(0, 100),
          target: target.slice(0, 160),
          details: details.slice(0, 400),
          ipAddress: "Verified OAuth Session",
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error("Failed to record admin audit log:", err);
      }
    },
    [cloudSyncEnabled, mutateLocal, adminUser.uid, adminUser.email, adminUsername]
  );

  const users = cloudSyncEnabled ? cloudUsers : localWorkspace.users;
  const orders = cloudSyncEnabled ? cloudOrders : localWorkspace.orders;
  const transactions = cloudSyncEnabled ? cloudTransactions : localWorkspace.transactions;
  const paymentRequests = useMemo(() => {
    const map = new Map<string, PaymentRequest>();
    for (const r of serverPaymentRequests) {
      map.set(r.id, r);
    }
    if (!cloudSyncEnabled) {
      for (const r of localWorkspace.paymentRequests) {
        map.set(r.id, r);
      }
    } else {
      for (const r of cloudPaymentRequests) {
        const prev = map.get(r.id);
        map.set(r.id, { ...prev, ...r });
      }
    }
    return Array.from(map.values());
  }, [
    cloudSyncEnabled,
    cloudPaymentRequests,
    localWorkspace.paymentRequests,
    serverPaymentRequests,
  ]);
  const pendingPayments = useMemo(
    () => paymentRequests.filter((p) => p.status === "Pending"),
    [paymentRequests]
  );
  const tickets = cloudSyncEnabled ? cloudTickets : localWorkspace.tickets;
  const providers = cloudSyncEnabled ? cloudProviders : localWorkspace.providers;
  const coupons = cloudSyncEnabled ? cloudCoupons : localWorkspace.coupons;
  const adminLogs = cloudSyncEnabled ? cloudAdminLogs : localWorkspace.adminLogs;
  const mergedServices = useMemo(
    () =>
      cloudSyncEnabled
        ? services
        : [...localWorkspace.customServices, ...services],
    [cloudSyncEnabled, localWorkspace.customServices, services]
  );
  const activeSiteSettings =
    (!cloudSyncEnabled && localWorkspace.siteSettings) || siteSettings;
  const activeAdvancedSettings =
    (!cloudSyncEnabled && localWorkspace.advancedSettings) || advancedSettings;
  const activePaymentConfig =
    (!cloudSyncEnabled && localWorkspace.paymentConfig) || paymentConfig;

  const currentTabLabel =
    ADMIN_TABS.find((t) => t.id === section)?.label || "1. Dashboard";

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {currentTabLabel}
            </h2>
            {pendingPayments.length > 0 && section !== "payments" && (
              <button
                type="button"
                onClick={() => onChangeSection("payments")}
                className="px-2.5 py-1 text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 rounded-lg cursor-pointer"
              >
                {pendingPayments.length} Pending Payment
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-slate-500 px-2">
              {adminUsername}
            </span>
            {section !== "api" && (
              <button
                type="button"
                onClick={() => onChangeSection("api")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                API Key Connect
              </button>
            )}
            {section !== "security" && (
              <button
                type="button"
                onClick={() => onChangeSection("security")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Change Admin Login
              </button>
            )}
            {onLockAdmin && (
              <button
                type="button"
                onClick={onLockAdmin}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lock Admin
              </button>
            )}
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap gap-1.5">
          {ADMIN_TABS.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSection(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Added Payment Notification Banner */}
      {pendingPayments.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 bg-amber-500 text-white rounded-lg shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="text-sm font-bold text-amber-950 dark:text-amber-100">
                User Added Payment — {pendingPayments.length} Pending Approval
              </div>
              <div className="text-xs text-amber-800 dark:text-amber-300">
                Latest:{" "}
                <strong>
                  {pendingPayments[0].userDisplayName || pendingPayments[0].userEmail}
                </strong>{" "}
                ({pendingPayments[0].userEmail}) sent{" "}
                <strong className="font-mono">
                  {formatMoney(pendingPayments[0].amount, currency)}
                </strong>{" "}
                via <strong>{pendingPayments[0].method}</strong> · Ref:{" "}
                <span className="font-mono">{pendingPayments[0].referenceCode}</span>
              </div>
            </div>
          </div>
          {section !== "payments" && (
            <button
              type="button"
              onClick={() => onChangeSection("payments")}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              View &amp; Approve Payment
            </button>
          )}
        </div>
      )}

      {!cloudSyncEnabled && (
        <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-600 dark:text-slate-400">
            Admin unlocked via Username &amp; Password ({adminUsername}). Changes save directly to your server Admin workspace.
          </span>
          {onConnectCloudSync && (
            <button
              type="button"
              onClick={onConnectCloudSync}
              className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Optional: Sync Live Cloud Users
            </button>
          )}
        </div>
      )}

      {(section === "dashboard" ||
        section === "users" ||
        section === "services" ||
        section === "orders") && (
        <AdminCoreModules
          section={section}
          users={users}
          orders={orders}
          paymentRequests={paymentRequests}
          services={mergedServices}
          currency={currency}
          adminUser={adminUser}
          adminToken={adminToken}
          cloudSyncEnabled={cloudSyncEnabled}
          onMutateLocal={mutateLocal}
          onJumpToPayments={() => onChangeSection("payments")}
          onLogAction={handleLogAction}
          onNotice={onNotice}
        />
      )}

      {(section === "api" || section === "payments" || section === "support") && (
        <AdminOpsModules
          section={section}
          providers={providers}
          orders={orders}
          paymentRequests={paymentRequests}
          transactions={transactions}
          paymentConfig={activePaymentConfig}
          tickets={tickets}
          currency={currency}
          adminUser={adminUser}
          adminToken={adminToken}
          cloudSyncEnabled={cloudSyncEnabled}
          onConnectCloudSync={onConnectCloudSync}
          onRefreshServerPayments={refreshServerPayments}
          onMutateLocal={mutateLocal}
          onLogAction={handleLogAction}
          onNotice={onNotice}
        />
      )}

      {(section === "website" || section === "security" || section === "advanced") && (
        <AdminSystemModules
          section={section}
          siteSettings={activeSiteSettings}
          advancedSettings={activeAdvancedSettings}
          coupons={coupons}
          adminLogs={adminLogs}
          users={users}
          adminUser={adminUser}
          adminUsername={adminUsername}
          adminToken={adminToken}
          cloudSyncEnabled={cloudSyncEnabled}
          onTokenRotated={onTokenRotated}
          onMutateLocal={mutateLocal}
          onLogAction={handleLogAction}
          onNotice={onNotice}
        />
      )}
    </div>
  );
};
