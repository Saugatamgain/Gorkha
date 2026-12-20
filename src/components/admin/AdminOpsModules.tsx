import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Plug,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../../firebase";
import {
  ApiProvider,
  BLUEPRINT_LIMITS,
  BoostOrder,
  CurrencyCode,
  PaymentMethodsConfig,
  PaymentRequest,
  SupportTicket,
  TicketMessage,
  UserAccount,
  WalletTransaction,
} from "../../types";
import { formatMoney, formatTimestamp } from "../../utils/currency";
import { LocalWorkspaceMutator } from "../../utils/adminLocalStore";

interface AdminOpsProps {
  section: "api" | "payments" | "support";
  providers: ApiProvider[];
  orders: BoostOrder[];
  paymentRequests: PaymentRequest[];
  transactions: WalletTransaction[];
  paymentConfig: PaymentMethodsConfig;
  tickets: SupportTicket[];
  currency: CurrencyCode;
  adminUser: UserAccount;
  adminToken: string;
  cloudSyncEnabled: boolean;
  onConnectCloudSync?: () => void;
  onRefreshServerPayments?: () => Promise<void>;
  onMutateLocal?: LocalWorkspaceMutator;
  onLogAction: (action: string, target: string, details: string) => Promise<void>;
  onNotice: (msg: string) => void;
}

export const AdminOpsModules: React.FC<AdminOpsProps> = ({
  section,
  providers,
  orders,
  paymentRequests,
  transactions,
  paymentConfig,
  tickets,
  currency,
  adminUser,
  adminToken,
  cloudSyncEnabled,
  onConnectCloudSync,
  onRefreshServerPayments,
  onMutateLocal,
  onLogAction,
  onNotice,
}) => {
  // API Providers State
  const [envProviderStatus, setEnvProviderStatus] = useState<{
    configured: boolean;
    urlHost: string;
  }>({ configured: false, urlHost: "" });
  const [generatedFreeKey, setGeneratedFreeKey] = useState<string | null>(null);
  const [copiedFreeKey, setCopiedFreeKey] = useState(false);
  const [connectingFree, setConnectingFree] = useState(false);
  const [syncingProvId, setSyncingProvId] = useState<string | null>(null);
  const [selectedProviderFilter, setSelectedProviderFilter] = useState<string>("All");
  const [extProvName, setExtProvName] = useState("");
  const [extProvUrl, setExtProvUrl] = useState("");
  const [extProvKey, setExtProvKey] = useState("");
  const [showExtKey, setShowExtKey] = useState(false);
  const [connectingExt, setConnectingExt] = useState(false);

  useEffect(() => {
    if (section !== "api" || !adminToken) return;
    fetch("/api/admin/smm/env-status", {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((r) => (r.ok ? r.json() : { configured: false, urlHost: "" }))
      .then((d: { configured?: boolean; urlHost?: string }) => {
        setEnvProviderStatus({
          configured: Boolean(d.configured),
          urlHost: d.urlHost || "",
        });
      })
      .catch(() => {
        setEnvProviderStatus({ configured: false, urlHost: "" });
      });
  }, [section, adminToken]);

  // Payment Gateway Config State
  const [gwForm, setGwForm] = useState<PaymentMethodsConfig>(paymentConfig);
  const [savingGw, setSavingGw] = useState(false);

  useEffect(() => {
    setGwForm(paymentConfig);
  }, [paymentConfig]);

  // Support System State
  const [ticketFilter, setTicketFilter] = useState<"All" | "Open" | "Answered" | "Closed">("All");
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [adminReply, setAdminReply] = useState("");

  const activeTicket =
    tickets.find((t) => t.id === activeTicketId) || tickets[0] || null;

  const paymentMethodTotals = useMemo(() => {
    const totals: Record<string, number> = {
      eSewa: 0,
      Khalti: 0,
      "IME Pay": 0,
      "Bank Transfer": 0,
    };
    for (const r of paymentRequests) {
      if (r.status === "Approved") {
        totals[r.method] = (totals[r.method] || 0) + r.amount;
      }
    }
    return totals;
  }, [paymentRequests]);

  // --- API Provider Handlers ---
  const saveProviderRecord = async (record: {
    name: string;
    apiUrl: string;
    apiKeyMasked: string;
    balance: number;
  }) => {
    if (!cloudSyncEnabled && onMutateLocal) {
      const pid = `prov_${Date.now().toString(36)}`;
      await onMutateLocal((prev) => ({
        ...prev,
        providers: [
          {
            id: pid,
            name: record.name,
            apiUrl: record.apiUrl,
            apiKeyMasked: record.apiKeyMasked,
            balance: record.balance,
            currency: "USD",
            status: "Active",
            syncedServices: 0,
            createdAt: new Date().toISOString(),
          },
          ...prev.providers,
        ],
      }));
      await onLogAction("ADD_API_PROVIDER", pid, record.name);
      return pid;
    }

    const pRef = doc(collection(db, "api_providers"));
    try {
      await setDoc(pRef, {
        name: record.name,
        apiUrl: record.apiUrl,
        apiKeyMasked: record.apiKeyMasked,
        balance: record.balance,
        currency: "USD",
        status: "Active",
        syncedServices: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onLogAction("ADD_API_PROVIDER", pRef.id, record.name);
      return pRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `api_providers/${pRef.id}`);
    }
  };

  const handleConnectFreeSandbox = async () => {
    setConnectingFree(true);
    try {
      const res = await fetch("/api/admin/smm/create-free-key", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        key?: string;
        masked?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.key || !data.masked) {
        onNotice(data.error || "Could not generate free sandbox API key.");
        return;
      }
      setGeneratedFreeKey(data.key);
      const endpoint =
        typeof window !== "undefined"
          ? `${window.location.origin}/api/v2`
          : "/api/v2";
      await saveProviderRecord({
        name: "SMM Boost Nepal Sandbox v2",
        apiUrl: endpoint,
        apiKeyMasked: data.masked,
        balance: 100000,
      });
      onNotice("Free Sandbox SMM API key generated and connected.");
    } catch {
      onNotice("Unable to connect Free Sandbox SMM API.");
    } finally {
      setConnectingFree(false);
    }
  };

  const handleConnectExternalProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extProvName.trim() || !extProvUrl.trim() || !extProvKey.trim()) {
      onNotice("Enter Provider Name, API URL, and API Key.");
      return;
    }
    setConnectingExt(true);
    try {
      const res = await fetch("/api/admin/smm/connect-provider", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: extProvName.trim(),
          apiUrl: extProvUrl.trim(),
          apiKey: extProvKey.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        name?: string;
        apiUrl?: string;
        masked?: string;
        balance?: number;
        verifiedLive?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.masked) {
        onNotice(data.error || "Could not connect provider API key.");
        return;
      }
      await saveProviderRecord({
        name: data.name || extProvName.trim(),
        apiUrl: data.apiUrl || extProvUrl.trim(),
        apiKeyMasked: data.masked,
        balance: Number(data.balance ?? 0),
      });
      setExtProvName("");
      setExtProvUrl("");
      setExtProvKey("");
      onNotice(
        data.verifiedLive
          ? `Provider API key connected! Live balance: ${data.balance}`
          : "Provider API key saved on server proxy. Ready to sync."
      );
    } catch {
      onNotice("Unable to reach server to connect API key.");
    } finally {
      setConnectingExt(false);
    }
  };

  const handleConnectEnvProvider = async () => {
    setConnectingFree(true);
    try {
      const res = await fetch("/api/admin/smm/check-balance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ useEnv: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        balance?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onNotice(data.error || "Could not verify external provider from Secrets.");
        return;
      }
      await saveProviderRecord({
        name: `External SMM (${envProviderStatus.urlHost || "Secret Proxy"})`,
        apiUrl: `https://${envProviderStatus.urlHost || "server-secret"}`,
        apiKeyMasked: "SERVER_SECRET",
        balance: Number(data.balance ?? 0),
      });
      onNotice("External SMM provider connected via server Secrets.");
    } catch {
      onNotice("Unable to reach external SMM provider.");
    } finally {
      setConnectingFree(false);
    }
  };

  const isFreeSandboxProvider = (prov: ApiProvider) =>
    prov.apiUrl.endsWith("/api/v2") || prov.name.includes("Free Sandbox");

  const handleCheckProviderBalance = async (prov: ApiProvider) => {
    setSyncingProvId(prov.id);
    try {
      const res = await fetch("/api/admin/smm/check-balance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          providerId: prov.id,
          useFreeSandbox: isFreeSandboxProvider(prov),
          useEnv: prov.apiKeyMasked === "SERVER_SECRET",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        balance?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onNotice(data.error || "Could not check provider balance.");
        return;
      }
      const nextBalance = Number(data.balance ?? prov.balance);
      if (!cloudSyncEnabled && onMutateLocal) {
        await onMutateLocal((prev) => ({
          ...prev,
          providers: prev.providers.map((p) =>
            p.id === prov.id ? { ...p, balance: nextBalance } : p
          ),
        }));
      } else {
        await updateDoc(doc(db, "api_providers", prov.id), {
          balance: nextBalance,
          updatedAt: serverTimestamp(),
        });
      }
      onNotice(`${prov.name} balance verified: ${formatMoney(nextBalance, currency)}`);
    } catch {
      onNotice("Balance check failed.");
    } finally {
      setSyncingProvId(null);
    }
  };

  const handleSyncProviderServices = async (prov: ApiProvider) => {
    setSyncingProvId(prov.id);
    try {
      const res = await fetch("/api/admin/smm/fetch-services", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          providerId: prov.id,
          useFreeSandbox: isFreeSandboxProvider(prov),
          useEnv: prov.apiKeyMasked === "SERVER_SECRET",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        services?: Array<{
          name: string;
          platform: string;
          category: string;
          ratePer1k: number;
          min: number;
          max: number;
          refill: string;
        }>;
        error?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.services)) {
        onNotice(data.error || "Could not sync services from provider.");
        return;
      }

      const imported = data.services;
      if (!cloudSyncEnabled && onMutateLocal) {
        const nowId = Date.now().toString(36);
        await onMutateLocal((prev) => ({
          ...prev,
          customServices: [
            ...imported.map((item, idx) => ({
              id: `svc_${nowId}_${idx}`,
              name: item.name.slice(0, 160),
              platform: item.platform,
              category: item.category,
              ratePer1k: item.ratePer1k,
              min: item.min,
              max: item.max,
              avgTime: "5 mins",
              speed: "50K / day",
              refill: item.refill,
              dripFeed: true,
              status: "Active" as const,
              providerId: prov.id,
              description: `Synced from ${prov.name}.`,
              createdBy: adminUser.uid,
              isCustom: true,
            })),
            ...prev.customServices,
          ],
          providers: prev.providers.map((p) =>
            p.id === prov.id
              ? { ...p, syncedServices: p.syncedServices + imported.length }
              : p
          ),
        }));
        await onLogAction(
          "SYNC_API_SERVICES",
          prov.id,
          `Imported ${imported.length} services from ${prov.name}`
        );
        onNotice(`Synced ${imported.length} services from ${prov.name}.`);
        return;
      }

      const batch = writeBatch(db);
      for (const item of imported) {
        const sRef = doc(collection(db, "services"));
        batch.set(sRef, {
          name: item.name.slice(0, 160),
          platform: item.platform,
          category: item.category,
          ratePer1k: item.ratePer1k,
          min: item.min,
          max: item.max,
          avgTime: "5 mins",
          speed: "50K / day",
          refill: item.refill,
          dripFeed: true,
          status: "Active",
          providerId: prov.id,
          description: `Synced from ${prov.name}.`,
          createdBy: adminUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, "api_providers", prov.id), {
        syncedServices: prov.syncedServices + imported.length,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await onLogAction(
        "SYNC_API_SERVICES",
        prov.id,
        `Imported ${imported.length} services from ${prov.name}`
      );
      onNotice(`Synced ${imported.length} services from ${prov.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "services");
    } finally {
      setSyncingProvId(null);
    }
  };

  // --- Payment Approval Handlers ---
  const handlePaymentDecision = async (
    req: PaymentRequest,
    decision: "Approved" | "Rejected"
  ) => {
    if (adminToken) {
      await fetch(`/api/admin/payment-requests/${encodeURIComponent(req.id)}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: decision }),
      }).catch(() => undefined);
    }

    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        paymentRequests: prev.paymentRequests.map((r) =>
          r.id === req.id ? { ...r, status: decision } : r
        ),
        users:
          decision === "Approved"
            ? prev.users.map((u) =>
                u.uid === req.userId
                  ? { ...u, balance: Number((u.balance + req.amount).toFixed(4)) }
                  : u
              )
            : prev.users,
      }));
      await onRefreshServerPayments?.();
      await onLogAction(
        "PAYMENT_DECISION",
        req.id,
        `${decision} ${req.method} रू ${req.amount} for ${req.userEmail}`
      );
      onNotice(`Payment request ${decision.toLowerCase()}.`);
      return;
    }

    const reqRef = doc(db, "payment_requests", req.id);
    const userRef = doc(db, "users", req.userId);
    const txRef = doc(collection(db, "transactions"));

    try {
      await runTransaction(db, async (tx) => {
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists() || reqSnap.data().status !== "Pending") return;
        tx.update(reqRef, {
          status: decision,
          updatedAt: serverTimestamp(),
        });
        if (decision === "Approved") {
          const uSnap = await tx.get(userRef);
          if (uSnap.exists()) {
            const currBal = Number(uSnap.data().balance ?? 0);
            tx.update(userRef, {
              balance: Number((currBal + req.amount).toFixed(4)),
              updatedAt: serverTimestamp(),
            });
            tx.set(txRef, {
              userId: req.userId,
              type: "deposit",
              amount: req.amount,
              description: `${req.method} Approved · Ref ${req.referenceCode}`.slice(
                0,
                BLUEPRINT_LIMITS.TX_DESC_MAX
              ),
              referenceId: req.id,
              createdAt: serverTimestamp(),
            });
          }
        }
      });
      await onRefreshServerPayments?.();
      await onLogAction(
        "PAYMENT_DECISION",
        req.id,
        `${decision} ${req.method} रू ${req.amount} for ${req.userEmail}`
      );
      onNotice(`Payment request ${decision.toLowerCase()}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payment_requests/${req.id}`);
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGw(true);
    try {
      if (adminToken) {
        await fetch("/api/admin/payment-config", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify(gwForm),
        }).catch(() => undefined);
      }
      if (!cloudSyncEnabled && onMutateLocal) {
        await onMutateLocal((prev) => ({
          ...prev,
          paymentConfig: gwForm,
        }));
        await onLogAction(
          "UPDATE_PAYMENT_GATEWAYS",
          "settings/payment_methods",
          "Updated eSewa, Khalti, IME Pay & Bank Transfer config"
        );
        onNotice("Payment gateway settings saved.");
        return;
      }

      await setDoc(doc(db, "settings", "payment_methods"), gwForm);
      await onLogAction(
        "UPDATE_PAYMENT_GATEWAYS",
        "settings/payment_methods",
        "Updated eSewa, Khalti, IME Pay & Bank Transfer config"
      );
      onNotice("Payment gateway settings saved.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "settings/payment_methods");
    } finally {
      setSavingGw(false);
    }
  };

  // --- Support Handlers ---
  const handleAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !adminReply.trim()) return;
    const nextMsgs: TicketMessage[] = [
      ...activeTicket.messages,
      {
        sender: "admin",
        text: adminReply.trim().slice(0, 1000),
        timestamp: new Date().toISOString(),
      },
    ];
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        tickets: prev.tickets.map((t) =>
          t.id === activeTicket.id
            ? { ...t, messages: nextMsgs, status: "Answered" }
            : t
        ),
      }));
      await onLogAction("REPLY_TICKET", activeTicket.id, "Admin replied to ticket");
      setAdminReply("");
      return;
    }

    try {
      await updateDoc(doc(db, "support_tickets", activeTicket.id), {
        messages: nextMsgs,
        status: "Answered",
        updatedAt: serverTimestamp(),
      });
      await onLogAction("REPLY_TICKET", activeTicket.id, "Admin replied to ticket");
      setAdminReply("");
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `support_tickets/${activeTicket.id}`
      );
    }
  };

  // --- Render Section 5: API Management ---
  if (section === "api") {
    const providerOrders =
      selectedProviderFilter === "All"
        ? orders.filter((o) => Boolean(o.providerId))
        : orders.filter((o) => o.providerId === selectedProviderFilter);

    return (
      <div className="space-y-6">
        <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/70 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Admin API Key Connect Page
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Paste your external SMM provider API URL and API Key to connect services automatically, or connect the built-in Free Sandbox SMM API with 1,050 Lifetime Non-Drop services.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 rounded-lg">
            {providers.length} Connected
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">
                Built-in Free Sandbox SMM API v2 (NPR Test Key)
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Generate a free SMM Boost Nepal API key connected to your live <span className="font-mono">/api/v2</span> endpoint to test balance checks, service auto-import, and API orders immediately without paying an external reseller.
            </p>
            <button
              type="button"
              disabled={connectingFree}
              onClick={handleConnectFreeSandbox}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {connectingFree ? "Connecting..." : "Connect Free Sandbox SMM API"}
            </button>
            {generatedFreeKey && (
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">
                    Generated Free Sandbox Key (copy now):
                  </div>
                  <div className="font-mono text-xs truncate">{generatedFreeKey}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedFreeKey);
                    setCopiedFreeKey(true);
                    setTimeout(() => setCopiedFreeKey(false), 1800);
                  }}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {copiedFreeKey ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Plug className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">
                Connect External SMM Reseller API Key
              </h3>
            </div>
            <form onSubmit={handleConnectExternalProvider} className="space-y-2.5">
              <input
                type="text"
                required
                value={extProvName}
                onChange={(e) => setExtProvName(e.target.value)}
                placeholder="Provider Name (e.g. Nepal SMM Hub)"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <input
                type="url"
                required
                value={extProvUrl}
                onChange={(e) => setExtProvUrl(e.target.value)}
                placeholder="https://provider-domain.com/api/v2"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <div className="relative">
                <input
                  type={showExtKey ? "text" : "password"}
                  required
                  value={extProvKey}
                  onChange={(e) => setExtProvKey(e.target.value)}
                  placeholder="Paste API Key (stored securely on server)"
                  className="w-full pl-3 pr-9 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowExtKey((s) => !s)}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label="Toggle API key visibility"
                >
                  {showExtKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={connectingExt}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Plug className="w-3.5 h-3.5" />
                  {connectingExt ? "Connecting API Key..." : "Connect API Key"}
                </button>
                {envProviderStatus.configured && (
                  <button
                    type="button"
                    disabled={connectingFree}
                    onClick={handleConnectEnvProvider}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Connect Env Secret ({envProviderStatus.urlHost})
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold">
              Connected API Providers ({providers.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {providers.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                No API providers connected yet. Click &quot;Connect Free Sandbox SMM API&quot; above to start for free.
              </div>
            ) : (
              providers.map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-semibold">
                      {p.name} ·{" "}
                      <span
                        className={
                          p.status === "Active" ? "text-emerald-600" : "text-slate-400"
                        }
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {p.apiUrl} · Key: {p.apiKeyMasked} · {p.syncedServices} services synced
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-semibold">
                      {formatMoney(p.balance, currency)}
                    </span>
                    <button
                      type="button"
                      disabled={syncingProvId === p.id}
                      onClick={() => handleCheckProviderBalance(p)}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Check Balance
                    </button>
                    <button
                      type="button"
                      disabled={syncingProvId === p.id}
                      onClick={() => handleSyncProviderServices(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-lg cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {syncingProvId === p.id ? "Syncing..." : "Sync & Auto-Import"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = p.status === "Active" ? "Inactive" : "Active";
                        if (!cloudSyncEnabled && onMutateLocal) {
                          await onMutateLocal((prev) => ({
                            ...prev,
                            providers: prev.providers.map((item) =>
                              item.id === p.id ? { ...item, status: nextStatus } : item
                            ),
                          }));
                        } else {
                          await updateDoc(doc(db, "api_providers", p.id), {
                            status: nextStatus,
                            updatedAt: serverTimestamp(),
                          });
                        }
                      }}
                      className="text-xs text-blue-600 hover:underline cursor-pointer"
                    >
                      Toggle
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!cloudSyncEnabled && onMutateLocal) {
                          await onMutateLocal((prev) => ({
                            ...prev,
                            providers: prev.providers.filter((item) => item.id !== p.id),
                          }));
                        } else {
                          await deleteDoc(doc(db, "api_providers", p.id));
                        }
                        onNotice("Provider removed.");
                      }}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Provider-wise Order Dispatch</h3>
            <select
              value={selectedProviderFilter}
              onChange={(e) => setSelectedProviderFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            >
              <option value="All">All Provider Orders ({providerOrders.length})</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          {providerOrders.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Orders routed to synced API provider services appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {providerOrders.map((o) => (
                <div key={o.id} className="py-2 flex justify-between">
                  <span>
                    #{o.id.slice(0, 8)} · {o.serviceName}
                  </span>
                  <span className="font-mono">{o.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- Render Section 6: Payment Management ---
  if (section === "payments") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {(["eSewa", "Khalti", "IME Pay", "Bank Transfer"] as const).map((m) => (
            <div
              key={m}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
            >
              <div className="text-xs text-slate-500">{m} Approved Volume</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">
                {formatMoney(paymentMethodTotals[m] || 0, currency)}
              </div>
            </div>
          ))}
        </div>

        {/* Manual Payment Approvals */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Manual Payment Approval Queue ({paymentRequests.length})
            </h3>
            {!cloudSyncEnabled && onConnectCloudSync && (
              <button
                type="button"
                onClick={onConnectCloudSync}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Connect Google Admin Sync to credit user cloud wallets live
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {paymentRequests.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                No payment proof submissions yet.
              </div>
            ) : (
              paymentRequests.map((req) => (
                <div
                  key={req.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-medium">
                      {req.method} · {formatMoney(req.amount, currency)} · Ref:{" "}
                      <span className="font-mono">{req.referenceCode}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {req.userDisplayName ? `${req.userDisplayName} · ` : ""}
                      {req.userEmail} · {req.note || "No remarks"} ·{" "}
                      {formatTimestamp(req.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {req.status === "Pending" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handlePaymentDecision(req, "Approved")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve &amp; Credit
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePaymentDecision(req, "Rejected")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`text-xs font-semibold ${
                          req.status === "Approved" ? "text-emerald-600" : "text-red-600"
                        }`}
                      >
                        {req.status}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Gateway Configuration (eSewa, Khalti, IME Pay, Bank Transfer) */}
        <form
          onSubmit={handleSavePaymentConfig}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h3 className="text-sm font-semibold">
            Configure Payment Gateways &amp; QR Codes (eSewa, Khalti, IME Pay, NIMB Bank)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={gwForm.esewaEnabled}
                  onChange={(e) =>
                    setGwForm({ ...gwForm, esewaEnabled: e.target.checked })
                  }
                />
                eSewa Integration
              </label>
              <input
                type="text"
                value={gwForm.esewaName || ""}
                onChange={(e) => setGwForm({ ...gwForm, esewaName: e.target.value })}
                placeholder="Account Holder Name (e.g. Januka Amgain)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.esewaId}
                onChange={(e) => setGwForm({ ...gwForm, esewaId: e.target.value })}
                placeholder="eSewa Number / ID (e.g. 9817182993)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.esewaQrUrl || ""}
                onChange={(e) => setGwForm({ ...gwForm, esewaQrUrl: e.target.value })}
                placeholder="eSewa QR Image URL"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.esewaInstructions}
                onChange={(e) =>
                  setGwForm({ ...gwForm, esewaInstructions: e.target.value })
                }
                placeholder="eSewa payment instructions"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
            </div>

            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={gwForm.khaltiEnabled}
                  onChange={(e) =>
                    setGwForm({ ...gwForm, khaltiEnabled: e.target.checked })
                  }
                />
                Khalti Integration
              </label>
              <input
                type="text"
                value={gwForm.khaltiName || ""}
                onChange={(e) => setGwForm({ ...gwForm, khaltiName: e.target.value })}
                placeholder="Account Holder Name (e.g. Januka Amgain)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.khaltiId}
                onChange={(e) => setGwForm({ ...gwForm, khaltiId: e.target.value })}
                placeholder="Khalti Number / ID (e.g. 9817182993)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.khaltiQrUrl || ""}
                onChange={(e) => setGwForm({ ...gwForm, khaltiQrUrl: e.target.value })}
                placeholder="Khalti Custom QR Image URL (leave empty for auto QR)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.khaltiInstructions}
                onChange={(e) =>
                  setGwForm({ ...gwForm, khaltiInstructions: e.target.value })
                }
                placeholder="Khalti payment instructions"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
            </div>

            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={gwForm.imePayEnabled}
                  onChange={(e) =>
                    setGwForm({ ...gwForm, imePayEnabled: e.target.checked })
                  }
                />
                IME Pay Integration
              </label>
              <input
                type="text"
                value={gwForm.imePayName || ""}
                onChange={(e) => setGwForm({ ...gwForm, imePayName: e.target.value })}
                placeholder="Account Holder Name (e.g. Januka Amgain)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.imePayId}
                onChange={(e) => setGwForm({ ...gwForm, imePayId: e.target.value })}
                placeholder="IME Pay Number / ID (e.g. 9817182993)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.imePayQrUrl || ""}
                onChange={(e) => setGwForm({ ...gwForm, imePayQrUrl: e.target.value })}
                placeholder="IME Pay Custom QR Image URL (leave empty for auto QR)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.imePayInstructions}
                onChange={(e) =>
                  setGwForm({ ...gwForm, imePayInstructions: e.target.value })
                }
                placeholder="IME Pay instructions"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
            </div>

            <div className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={gwForm.bankEnabled}
                  onChange={(e) =>
                    setGwForm({ ...gwForm, bankEnabled: e.target.checked })
                  }
                />
                Bank Transfer (NIMB)
              </label>
              <input
                type="text"
                value={gwForm.bankName || ""}
                onChange={(e) => setGwForm({ ...gwForm, bankName: e.target.value })}
                placeholder="Bank Title (e.g. NIMB Bank)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.bankHolderName || ""}
                onChange={(e) =>
                  setGwForm({ ...gwForm, bankHolderName: e.target.value })
                }
                placeholder="Account Holder Name (e.g. Saugat Amgain)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.bankAccountNumber || ""}
                onChange={(e) =>
                  setGwForm({ ...gwForm, bankAccountNumber: e.target.value })
                }
                placeholder="Account Number (e.g. 21905440256667)"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <input
                type="text"
                value={gwForm.bankQrUrl || ""}
                onChange={(e) => setGwForm({ ...gwForm, bankQrUrl: e.target.value })}
                placeholder="Bank QR Image URL"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
              <textarea
                rows={2}
                value={gwForm.bankDetails}
                onChange={(e) => setGwForm({ ...gwForm, bankDetails: e.target.value })}
                placeholder="Bank Name, Account Name, Account Number, Branch"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingGw}
            className="px-5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            {savingGw ? "Saving..." : "Save Payment Settings"}
          </button>
        </form>

        {/* All Platform Transactions */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold">
              Platform-Wide Transaction History ({transactions.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
            {transactions.map((tx) => (
              <div key={tx.id} className="px-5 py-2.5 flex justify-between gap-4">
                <div>
                  <span className="font-semibold uppercase">{tx.type}</span> ·{" "}
                  {tx.description} ·{" "}
                  <span className="font-mono text-slate-400">{tx.userId.slice(0, 8)}</span>
                </div>
                <span className="font-mono font-semibold">
                  {formatMoney(tx.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // --- Render Section 7: Support System ---
  const visibleTickets = tickets.filter((t) =>
    ticketFilter === "All" ? true : t.status === ticketFilter
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["All", "Open", "Answered", "Closed"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setTicketFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              ticketFilter === st
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
        <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[500px] overflow-y-auto">
          {visibleTickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No support tickets in this queue.
            </div>
          ) : (
            visibleTickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTicketId(t.id)}
                className={`w-full text-left p-4 cursor-pointer ${
                  activeTicket?.id === t.id
                    ? "bg-blue-50/70 dark:bg-blue-950/30"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                }`}
              >
                <div className="text-sm font-medium truncate">{t.subject}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {t.userEmail} · {t.category} · {t.status}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="md:col-span-7 flex flex-col">
          {activeTicket ? (
            <>
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{activeTicket.subject}</div>
                  <div className="text-xs text-slate-500">
                    {activeTicket.userEmail} · {activeTicket.priority} Priority
                  </div>
                </div>
                <select
                  value={activeTicket.status}
                  onChange={async (e) => {
                    const next = e.target.value as SupportTicket["status"];
                    if (!cloudSyncEnabled && onMutateLocal) {
                      await onMutateLocal((prev) => ({
                        ...prev,
                        tickets: prev.tickets.map((t) =>
                          t.id === activeTicket.id ? { ...t, status: next } : t
                        ),
                      }));
                    } else {
                      await updateDoc(doc(db, "support_tickets", activeTicket.id), {
                        status: next,
                        updatedAt: serverTimestamp(),
                      });
                    }
                    await onLogAction("TICKET_STATUS", activeTicket.id, next);
                  }}
                  className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
                >
                  <option value="Open">Open</option>
                  <option value="Answered">Answered</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[340px]">
                {activeTicket.messages.map((m, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-lg text-sm max-w-[85%] ${
                      m.sender === "admin"
                        ? "bg-blue-600 text-white ml-auto"
                        : "bg-slate-100 dark:bg-slate-800 mr-auto"
                    }`}
                  >
                    <div className="text-[11px] opacity-75 mb-1">
                      {m.sender === "admin" ? "Admin Reply" : activeTicket.userEmail}
                    </div>
                    <div>{m.text}</div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleAdminReply}
                className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
              >
                <input
                  type="text"
                  value={adminReply}
                  onChange={(e) => setAdminReply(e.target.value)}
                  placeholder="Write live admin reply..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Reply
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              Select a support ticket to inspect and reply.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
