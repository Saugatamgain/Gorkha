import React, { useMemo, useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import {
  ArrowRight,
  Award,
  Check,
  Code2,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  ListOrdered,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  PlusCircle,
  Search,
  Send,
  Settings,
  Shield,
  Sun,
  User as UserIcon,
  Wallet,
} from "lucide-react";
import {
  db,
  resetUserPasswordEmail,
  updateCurrentUserPassword,
} from "../firebase";
import {
  BoostOrder,
  CurrencyCode,
  NavTab,
  PaymentRequest,
  SupportTicket,
  UserAccount,
  WalletTransaction,
} from "../types";
import { formatMoney, formatTimestamp } from "../utils/currency";

interface ProfileViewProps {
  userAccount: UserAccount | null;
  orders: BoostOrder[];
  transactions: WalletTransaction[];
  paymentRequests: PaymentRequest[];
  tickets: SupportTicket[];
  currency: CurrencyCode;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  accentMode: "indigo" | "violet" | "blue" | "emerald";
  onChangeAccentMode: (mode: "indigo" | "violet" | "blue" | "emerald") => void;
  onNotice: (msg: string) => void;
  onRequireAuth: () => void;
  onSignOut: () => void;
  onNavigate: (tab: Exclude<NavTab, "admin" | "profile" | "login">) => void;
}

type ProfileSubTab = "overview" | "wallet" | "orders" | "settings";

interface MemberTier {
  name: string;
  minSpent: number;
  nextSpent: number | null;
  nextName: string | null;
  perk: string;
}

function getMemberTier(totalSpent: number): MemberTier {
  if (totalSpent >= 100000) {
    return {
      name: "VIP Agency",
      minSpent: 100000,
      nextSpent: null,
      nextName: null,
      perk: "Priority queue & dedicated support via WhatsApp & Telegram",
    };
  }
  if (totalSpent >= 25000) {
    return {
      name: "Gold Partner",
      minSpent: 25000,
      nextSpent: 100000,
      nextName: "VIP Agency",
      perk: "Bulk order priority & faster refill verification",
    };
  }
  if (totalSpent >= 5000) {
    return {
      name: "Silver Reseller",
      minSpent: 5000,
      nextSpent: 25000,
      nextName: "Gold Partner",
      perk: "API v2 reseller access & multi-platform dispatch",
    };
  }
  return {
    name: "Starter Member",
    minSpent: 0,
    nextSpent: 5000,
    nextName: "Silver Reseller",
    perk: "Instant NPR wallet ordering & QR deposit tracking",
  };
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  userAccount,
  orders,
  transactions,
  paymentRequests,
  tickets,
  currency,
  darkMode,
  onToggleDarkMode,
  accentMode,
  onChangeAccentMode,
  onNotice,
  onRequireAuth,
  onSignOut,
  onNavigate,
}) => {
  const [subTab, setSubTab] = useState<ProfileSubTab>("overview");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userAccount?.displayName || "");
  const [savingName, setSavingName] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<
    "All" | "Pending" | "Approved" | "Rejected"
  >("All");
  const [orderSearch, setOrderSearch] = useState("");
  const [confirmBeforeOrder, setConfirmBeforeOrder] = useState<boolean>(() => {
    try {
      return localStorage.getItem("vs_pref_confirm_order") !== "false";
    } catch {
      return true;
    }
  });
  const [lowBalanceAlert, setLowBalanceAlert] = useState<boolean>(() => {
    try {
      return localStorage.getItem("vs_pref_low_balance_alert") !== "false";
    } catch {
      return true;
    }
  });

  const handleCopy = (key: string, value: string, label: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    onNotice(`${label} copied.`);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const toggleConfirmOrderPref = () => {
    const next = !confirmBeforeOrder;
    setConfirmBeforeOrder(next);
    try {
      localStorage.setItem("vs_pref_confirm_order", String(next));
    } catch {
      // ignore storage quota errors
    }
    onNotice(
      next ? "Order confirmation preference enabled." : "Quick submit preference saved."
    );
  };

  const toggleLowBalancePref = () => {
    const next = !lowBalanceAlert;
    setLowBalanceAlert(next);
    try {
      localStorage.setItem("vs_pref_low_balance_alert", String(next));
    } catch {
      // ignore storage quota errors
    }
    onNotice(
      next ? "Low-balance warning preference enabled." : "Low-balance warning muted."
    );
  };

  const orderStats = useMemo(() => {
    let completed = 0;
    let active = 0;
    let pending = 0;
    let cancelled = 0;
    for (const o of orders) {
      if (o.status === "Completed") completed += 1;
      else if (o.status === "Processing" || o.status === "In Progress") active += 1;
      else if (o.status === "Pending") pending += 1;
      else if (o.status === "Cancelled" || o.status === "Partial") cancelled += 1;
    }
    return { completed, active, pending, cancelled };
  }, [orders]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === "All") return paymentRequests;
    return paymentRequests.filter((p) => p.status === paymentFilter);
  }, [paymentRequests, paymentFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.serviceName.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        o.platform.toLowerCase().includes(q) ||
        o.link.toLowerCase().includes(q)
    );
  }, [orders, orderSearch]);

  if (!userAccount) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center mx-auto">
            <UserIcon className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Account Profile & Member Hub
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Sign in with Google to access your NPR wallet ledger, real-time QR deposit
            approval tracker, loyalty tier progress, referral invite link, and API token.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onRequireAuth}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Login / Register
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium rounded-lg cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {darkMode ? "Light Theme" : "Dark Theme"}
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <a
            href="https://wa.me/9779817172993"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-emerald-500 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500">WhatsApp Support</div>
                <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                  9817172993
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </a>

          <a
            href="https://t.me/saugatamghain"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-sky-500 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 flex items-center justify-center">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500">Telegram Support</div>
                <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                  @saugatamghain
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </a>
        </div>
      </div>
    );
  }

  const pendingPayments = paymentRequests.filter(
    (p) => p.status === "Pending"
  ).length;
  const openTicketsCount = tickets.filter((t) => t.status !== "Closed").length;
  const referralCode =
    userAccount.referralCode || userAccount.uid.slice(0, 8).toUpperCase();
  const referralLink =
    typeof window !== "undefined"
      ? `${window.location.origin}/?ref=${referralCode}`
      : `https://vervescale.example.com/?ref=${referralCode}`;
  const apiTokenPreview = `vs_live_${userAccount.uid.slice(0, 12)}`;
  const tier = getMemberTier(userAccount.totalSpent || 0);
  const tierProgress = tier.nextSpent
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(
            (((userAccount.totalSpent || 0) - tier.minSpent) /
              (tier.nextSpent - tier.minSpent)) *
              100
          )
        )
      )
    : 100;

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim();
    if (cleaned.length < 2 || cleaned.length > 120) {
      onNotice("Display name must be between 2 and 120 characters.");
      return;
    }
    setSavingName(true);
    try {
      await updateDoc(doc(db, "users", userAccount.uid), {
        displayName: cleaned,
        updatedAt: serverTimestamp(),
      });
      setEditingName(false);
      onNotice("Profile name updated.");
    } catch (err: unknown) {
      onNotice(
        err instanceof Error ? err.message : "Could not update profile name."
      );
    } finally {
      setSavingName(false);
    }
  };

  const handleSendMyResetEmail = async () => {
    setResettingPassword(true);
    try {
      await resetUserPasswordEmail(userAccount.email);
      onNotice(`Password reset link sent to ${userAccount.email}.`);
    } catch (err: unknown) {
      onNotice(
        err instanceof Error
          ? err.message
          : "Could not send password reset email."
      );
    } finally {
      setResettingPassword(false);
    }
  };

  const handleUpdateMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.length < 6) {
      onNotice("New password must be at least 6 characters.");
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      onNotice("Passwords do not match.");
      return;
    }
    setResettingPassword(true);
    try {
      await updateCurrentUserPassword(newPasswordInput);
      setNewPasswordInput("");
      setConfirmPasswordInput("");
      onNotice("Your account password has been updated.");
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code === "auth/requires-recent-login") {
        onNotice(
          "For security, click 'Send Password Reset Email' below or sign in again before changing password."
        );
      } else {
        onNotice(
          err instanceof Error ? err.message : "Could not update password."
        );
      }
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Profile Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          {userAccount.photoURL ? (
            <img
              src={userAccount.photoURL}
              alt={userAccount.displayName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xl font-bold shrink-0">
              {(userAccount.displayName || "U").charAt(0).toUpperCase()}
            </div>
          )}

          <div className="min-w-0 space-y-1.5">
            {editingName ? (
              <form
                onSubmit={handleSaveDisplayName}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  minLength={2}
                  maxLength={120}
                  className="px-3 py-1.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  placeholder="Display name"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingName ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingName(false);
                    setNameDraft(userAccount.displayName);
                  }}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 text-xs rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                  {userAccount.displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(userAccount.displayName);
                    setEditingName(true);
                  }}
                  className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                  title="Edit display name"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {userAccount.role === "admin" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-md">
                    <Shield className="w-3 h-3" />
                    Admin
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 truncate">
                <Mail className="w-3.5 h-3.5 shrink-0" />
                {userAccount.email}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  userAccount.status === "Blocked"
                    ? "font-semibold text-red-600"
                    : "font-semibold text-emerald-600"
                }
              >
                {userAccount.status || "Active"} Account
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-indigo-600">{tier.name}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>User ID:</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {userAccount.uid}
              </span>
              <button
                type="button"
                onClick={() => handleCopy("uid", userAccount.uid, "User ID")}
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                title="Copy User ID"
              >
                {copiedKey === "uid" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <span aria-hidden="true">·</span>
              <span>ID Balance:</span>
              <span className="font-mono font-bold text-indigo-600 tabular-nums">
                {formatMoney(userAccount.balance, currency)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Referral Code:</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {referralCode}
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopy("refCode", referralCode, "Referral code")
                }
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                title="Copy referral code"
              >
                {copiedKey === "refCode" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopy("refLink", referralLink, "Invite link")
                }
                className="text-xs text-indigo-600 hover:underline cursor-pointer"
              >
                {copiedKey === "refLink" ? "Link Copied" : "Copy Invite Link"}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("wallet")}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" />
            Add Funds (NPR)
          </button>
          <button
            type="button"
            onClick={() => onNavigate("new-order")}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            New Order
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Profile Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: "overview", label: "Overview", icon: UserIcon },
            { id: "wallet", label: "Wallet & Deposits", icon: Wallet },
            { id: "orders", label: "Orders & Activity", icon: ListOrdered },
            { id: "settings", label: "Settings & API", icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {tab.id === "wallet" && pendingPayments > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[10px] font-mono bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded">
                  {pendingPayments}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Wallet Balance (NPR)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-indigo-600">
            {formatMoney(userAccount.balance, currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Spent (NPR)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatMoney(userAccount.totalSpent, currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Orders</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {userAccount.totalOrders.toLocaleString()}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Approvals</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600">
            {pendingPayments}
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: OVERVIEW */}
      {subTab === "overview" && (
        <div className="space-y-6">
          {/* Member Tier Progress & Direct Support */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-semibold">
                    Membership Tier: {tier.name}
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {tier.nextSpent
                    ? `Next: ${tier.nextName} (${formatMoney(tier.nextSpent, currency)})`
                    : "Top Tier Unlocked"}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all"
                  style={{ width: `${tierProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-500">{tier.perk}</p>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">
                Direct Support Contacts
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href="https://wa.me/9779817172993"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-emerald-500 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">WhatsApp</div>
                    <div className="text-xs font-mono font-semibold truncate">
                      9817172993
                    </div>
                  </div>
                </a>
                <a
                  href="https://t.me/saugatamghain"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-sky-500 transition-colors"
                >
                  <Send className="w-4 h-4 text-sky-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">Telegram</div>
                    <div className="text-xs font-mono font-semibold truncate">
                      @saugatamghain
                    </div>
                  </div>
                </a>
              </div>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold">Quick Account Shortcuts</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                {
                  tab: "new-order" as const,
                  label: "Place Order",
                  sub: "Boost campaign",
                  icon: PlusCircle,
                },
                {
                  tab: "services" as const,
                  label: "All Services",
                  sub: "Browse NPR rates",
                  icon: LayoutGrid,
                },
                {
                  tab: "wallet" as const,
                  label: "Add Funds",
                  sub: "QR & Bank NPR",
                  icon: Wallet,
                },
                {
                  tab: "support" as const,
                  label: "Help Tickets",
                  sub: `${openTicketsCount} active`,
                  icon: LifeBuoy,
                },
                {
                  tab: "api-docs" as const,
                  label: "API v2 Docs",
                  sub: "Reseller endpoint",
                  icon: Code2,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => onNavigate(item.tab)}
                    className="p-3.5 text-left border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 rounded-lg transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="w-4 h-4 text-indigo-600" />
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600" />
                    </div>
                    <div className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{item.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Two Recent Summary Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Recent Deposit Requests</h3>
                <button
                  type="button"
                  onClick={() => setSubTab("wallet")}
                  className="text-xs text-indigo-600 hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {paymentRequests.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No payment requests submitted yet.
                  </div>
                ) : (
                  paymentRequests.slice(0, 4).map((req) => (
                    <div
                      key={req.id}
                      className="px-5 py-3 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="font-medium">
                          {req.method} · Ref {req.referenceCode}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatTimestamp(req.createdAt)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-semibold tabular-nums">
                          {formatMoney(req.amount, currency)}
                        </div>
                        <div
                          className={`text-xs font-semibold ${
                            req.status === "Approved"
                              ? "text-emerald-600"
                              : req.status === "Rejected"
                              ? "text-red-600"
                              : "text-amber-600"
                          }`}
                        >
                          {req.status}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Recent Orders</h3>
                <button
                  type="button"
                  onClick={() => setSubTab("orders")}
                  className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  Filter Orders
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {orders.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No orders placed yet.
                  </div>
                ) : (
                  orders.slice(0, 4).map((ord) => (
                    <div
                      key={ord.id}
                      className="px-5 py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {ord.serviceName}
                        </div>
                        <div className="text-xs text-slate-500">
                          Qty {ord.quantity.toLocaleString()} ·{" "}
                          {formatTimestamp(ord.createdAt)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-semibold tabular-nums">
                          {formatMoney(ord.charge, currency)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {ord.status}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: WALLET & DEPOSITS */}
      {subTab === "wallet" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Payment Approval Requests ({filteredPayments.length})
              </h3>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                {(["All", "Pending", "Approved", "Rejected"] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPaymentFilter(st)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                        paymentFilter === st
                          ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                          : "text-slate-500"
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredPayments.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                  <p>No {paymentFilter === "All" ? "" : paymentFilter.toLowerCase()} deposit requests found.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate("wallet")}
                    className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                  >
                    Submit a QR Deposit (Min रू 100)
                  </button>
                </div>
              ) : (
                filteredPayments.map((req) => (
                  <div
                    key={req.id}
                    className="px-5 py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {req.method} · Ref {req.referenceCode}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {formatTimestamp(req.createdAt)}
                        {req.note ? ` · ${req.note}` : ""}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold tabular-nums">
                        {formatMoney(req.amount, currency)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          req.status === "Approved"
                            ? "text-emerald-600"
                            : req.status === "Rejected"
                            ? "text-red-600"
                            : "text-amber-600"
                        }`}
                      >
                        {req.status}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Wallet Ledger ({transactions.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("wallet")}
                className="text-xs text-indigo-600 hover:underline cursor-pointer"
              >
                Open Add Funds
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm max-h-[420px] overflow-y-auto">
              {transactions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No wallet transactions recorded yet.
                </div>
              ) : (
                transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-5 py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {tx.description}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tx.type.toUpperCase()} · {formatTimestamp(tx.createdAt)}
                      </div>
                    </div>
                    <div
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        tx.type === "order"
                          ? "text-slate-900 dark:text-slate-100"
                          : "text-emerald-600"
                      }`}
                    >
                      {tx.type === "order" ? "-" : "+"}
                      {formatMoney(tx.amount, currency)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ORDERS & ACTIVITY */}
      {subTab === "orders" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Completed</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-600">
                {orderStats.completed}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">In Progress</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-indigo-600">
                {orderStats.active}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Pending</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-600">
                {orderStats.pending}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Cancelled / Partial</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {orderStats.cancelled}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">
                Your Order History ({filteredOrders.length})
              </h3>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order, link, service..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("orders")}
                  className="text-xs text-indigo-600 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                >
                  Full Tracker
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredOrders.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No matching orders found.
                </div>
              ) : (
                filteredOrders.slice(0, 15).map((ord) => (
                  <div
                    key={ord.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {ord.serviceName}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-md">
                        {ord.platform} · Qty {ord.quantity.toLocaleString()} ·{" "}
                        {ord.link}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold tabular-nums">
                        {formatMoney(ord.charge, currency)}
                      </div>
                      <div className="text-xs text-slate-500">
                        {ord.status} · {formatTimestamp(ord.createdAt)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: SETTINGS & API */}
      {subTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">
                Account & Interface Preferences
              </h3>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between p-3 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div>
                  <div className="font-medium">Appearance Theme</div>
                  <div className="text-xs text-slate-500">
                    Switch between Light and Dark panel mode
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {darkMode ? (
                    <>
                      <Sun className="w-3.5 h-3.5" /> Light
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5" /> Dark
                    </>
                  )}
                </button>
              </div>

              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5">
                <div>
                  <div className="font-medium">Color Mode</div>
                  <div className="text-xs text-slate-500">
                    Choose your SMM Boost Nepal accent palette
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: "indigo", label: "Boost Indigo", swatch: "#4f46e5" },
                      { id: "violet", label: "Royal Violet", swatch: "#7c3aed" },
                      { id: "blue", label: "Cobalt Blue", swatch: "#2563eb" },
                      { id: "emerald", label: "Nepal Emerald", swatch: "#059669" },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onChangeAccentMode(c.id)}
                      className={`flex items-center gap-2 px-2.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                        accentMode === c.id
                          ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: c.swatch }}
                      />
                      <span className="truncate">{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div>
                  <div className="font-medium">Order Confirmation Prompt</div>
                  <div className="text-xs text-slate-500">
                    Review NPR charge summary before placing orders
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleConfirmOrderPref}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    confirmBeforeOrder
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {confirmBeforeOrder ? "Enabled" : "Disabled"}
                </button>
              </div>

              <div className="flex items-center justify-between p-3 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div>
                  <div className="font-medium">Low NPR Balance Reminder</div>
                  <div className="text-xs text-slate-500">
                    Show prompt when balance drops below रू 100
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleLowBalancePref}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    lowBalanceAlert
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {lowBalanceAlert ? "Enabled" : "Disabled"}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-semibold">
                  Developer API Key & Support
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("api-docs")}
                className="text-xs text-indigo-600 hover:underline cursor-pointer"
              >
                Open API Docs
              </button>
            </div>

            <div className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-slate-500">
                  Personal Panel API Identifier
                </div>
                <div className="mt-1 font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                  {apiTokenPreview}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy("apiToken", apiTokenPreview, "API token")
                }
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                title="Copy API token"
              >
                {copiedKey === "apiToken" ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500">Support Tickets</div>
                <div className="text-sm font-semibold mt-0.5">
                  {tickets.length} Total · {openTicketsCount} Active
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("support")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                Open Support
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">Reset Password</div>
                  <div className="text-xs text-slate-500">
                    Send a reset link to {userAccount.email} or set a new password
                  </div>
                </div>
                <button
                  type="button"
                  disabled={resettingPassword}
                  onClick={handleSendMyResetEmail}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Send Reset Email
                </button>
              </div>
              <form onSubmit={handleUpdateMyPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="New password"
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Confirm password"
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={resettingPassword}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {resettingPassword ? "Saving..." : "Update Password"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
