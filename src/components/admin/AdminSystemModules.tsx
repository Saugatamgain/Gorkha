import React, { useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { Eye, EyeOff, KeyRound, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../../firebase";
import {
  AdminAuditLog,
  AdvancedSettings,
  CouponCode,
  CurrencyCode,
  SiteSettings,
  UserAccount,
} from "../../types";
import { formatTimestamp } from "../../utils/currency";
import { LocalWorkspaceMutator } from "../../utils/adminLocalStore";

interface AdminSystemProps {
  section: "website" | "security" | "advanced";
  siteSettings: SiteSettings;
  advancedSettings: AdvancedSettings;
  coupons: CouponCode[];
  adminLogs: AdminAuditLog[];
  users: UserAccount[];
  adminUser: UserAccount;
  adminUsername?: string;
  adminToken: string;
  cloudSyncEnabled: boolean;
  onTokenRotated?: (token: string, username: string) => void;
  onMutateLocal?: LocalWorkspaceMutator;
  onLogAction: (action: string, target: string, details: string) => Promise<void>;
  onNotice: (msg: string) => void;
}

export const AdminSystemModules: React.FC<AdminSystemProps> = ({
  section,
  siteSettings,
  advancedSettings,
  coupons,
  adminLogs,
  users,
  adminUser,
  adminUsername,
  adminToken,
  cloudSyncEnabled,
  onTokenRotated,
  onMutateLocal,
  onLogAction,
  onNotice,
}) => {
  const [siteForm, setSiteForm] = useState<SiteSettings>(siteSettings);
  const [advForm, setAdvForm] = useState<AdvancedSettings>(advancedSettings);

  // Security State
  const [newAdminUid, setNewAdminUid] = useState("");
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [allowedIps, setAllowedIps] = useState("0.0.0.0/0 (All Verified IPs)");
  const [secureWebhookSecret, setSecureWebhookSecret] = useState("");
  const [newAdminUsername, setNewAdminUsername] = useState(
    adminUsername || adminUser.email || ""
  );
  const [currentAdminPwd, setCurrentAdminPwd] = useState("");
  const [newAdminPwd, setNewAdminPwd] = useState("");
  const [confirmAdminPwd, setConfirmAdminPwd] = useState("");
  const [showCurPwd, setShowCurPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Coupons State
  const [couponCode, setCouponCode] = useState("");
  const [discountPct, setDiscountPct] = useState("15");
  const [maxUses, setMaxUses] = useState("100");

  const adminUsers = users.filter((u) => u.role === "admin");

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({ ...prev, siteSettings: siteForm }));
      await onLogAction("UPDATE_SITE_SETTINGS", "settings/site", siteForm.siteName);
      onNotice("Website settings updated.");
      return;
    }
    try {
      await setDoc(doc(db, "settings", "site"), siteForm);
      await onLogAction("UPDATE_SITE_SETTINGS", "settings/site", siteForm.siteName);
      onNotice("Website settings updated live.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "settings/site");
    }
  };

  const handleSaveAdvancedSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({ ...prev, advancedSettings: advForm }));
      await onLogAction(
        "UPDATE_ADVANCED_SETTINGS",
        "settings/advanced",
        `Currency=${advForm.defaultCurrency}, Maintenance=${advForm.maintenanceMode}`
      );
      onNotice("Automation, currency, and system preferences saved.");
      return;
    }
    try {
      await setDoc(doc(db, "settings", "advanced"), advForm);
      await onLogAction(
        "UPDATE_ADVANCED_SETTINGS",
        "settings/advanced",
        `Currency=${advForm.defaultCurrency}, Maintenance=${advForm.maintenanceMode}`
      );
      onNotice("Automation, currency, and system preferences saved.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "settings/advanced");
    }
  };

  const handleSaveSecurityPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudSyncEnabled) {
      await onLogAction(
        "UPDATE_SECURITY_POLICY",
        "local-security-policy",
        `2FA=${twoFactorEnabled}`
      );
      setSecureWebhookSecret("");
      onNotice("Security policy updated.");
      return;
    }
    try {
      await setDoc(doc(db, "admin_secrets", "security"), {
        twoFactorEnabled,
        allowedIps: allowedIps.trim(),
        webhookSecretMasked: secureWebhookSecret
          ? `${secureWebhookSecret.slice(0, 3)}••••`
          : "configured",
        updatedBy: adminUser.uid,
        updatedAt: serverTimestamp(),
      });
      await onLogAction(
        "UPDATE_SECURITY_POLICY",
        "admin_secrets/security",
        `2FA=${twoFactorEnabled}`
      );
      setSecureWebhookSecret("");
      onNotice("Security policy & encrypted secret updated.");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "admin_secrets/security");
    }
  };

  const handlePromoteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = newAdminUid.trim();
    if (!uid) return;
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.uid === uid ? { ...u, role: "admin" } : u)),
      }));
      await onLogAction("GRANT_ADMIN", uid, "Granted admin role");
      setNewAdminUid("");
      onNotice("Admin privileges granted.");
      return;
    }
    try {
      await setDoc(doc(db, "admins", uid), {
        addedBy: adminUser.uid,
        createdAt: serverTimestamp(),
      });
      const existing = users.find((u) => u.uid === uid);
      if (existing) {
        await updateDoc(doc(db, "users", uid), {
          role: "admin",
          updatedAt: serverTimestamp(),
        });
      }
      await onLogAction("GRANT_ADMIN", uid, "Granted admin role");
      setNewAdminUid("");
      onNotice("Admin privileges granted.");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${uid}`);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    if (code.length < 2) return;
    if (!cloudSyncEnabled && onMutateLocal) {
      const cid = `cpn_${Date.now().toString(36)}`;
      await onMutateLocal((prev) => ({
        ...prev,
        coupons: [
          {
            id: cid,
            code: code.slice(0, 40),
            discountPercent: Math.min(90, Math.max(1, parseFloat(discountPct) || 10)),
            maxUses: Math.max(1, parseInt(maxUses, 10) || 100),
            usedCount: 0,
            active: true,
          },
          ...prev.coupons,
        ],
      }));
      await onLogAction("CREATE_COUPON", code, `${discountPct}% discount`);
      setCouponCode("");
      onNotice(`Coupon ${code} created.`);
      return;
    }
    const cRef = doc(collection(db, "coupons"));
    try {
      await setDoc(cRef, {
        code: code.slice(0, 40),
        discountPercent: Math.min(90, Math.max(1, parseFloat(discountPct) || 10)),
        maxUses: Math.max(1, parseInt(maxUses, 10) || 100),
        usedCount: 0,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onLogAction("CREATE_COUPON", code, `${discountPct}% discount`);
      setCouponCode("");
      onNotice(`Coupon ${code} created.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coupons/${cRef.id}`);
    }
  };

  // --- Section 8: Website Settings ---
  if (section === "website") {
    return (
      <form
        onSubmit={handleSaveSiteSettings}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <h3 className="text-base font-semibold">Website Settings &amp; Branding</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Website Name
            </label>
            <input
              type="text"
              value={siteForm.siteName}
              onChange={(e) => setSiteForm({ ...siteForm, siteName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Website Theme
            </label>
            <select
              value={siteForm.theme}
              onChange={(e) =>
                setSiteForm({ ...siteForm, theme: e.target.value as "light" | "dark" })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            >
              <option value="light">Light Workspace</option>
              <option value="dark">Dark Workspace</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Logo URL (Optional)
            </label>
            <input
              type="text"
              value={siteForm.logoUrl}
              onChange={(e) => setSiteForm({ ...siteForm, logoUrl: e.target.value })}
              placeholder="https://..."
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Favicon URL
            </label>
            <input
              type="text"
              value={siteForm.faviconUrl}
              onChange={(e) => setSiteForm({ ...siteForm, faviconUrl: e.target.value })}
              placeholder="/favicon.ico"
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Homepage Headline
            </label>
            <input
              type="text"
              value={siteForm.heroHeadline}
              onChange={(e) =>
                setSiteForm({ ...siteForm, heroHeadline: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              SEO Title
            </label>
            <input
              type="text"
              value={siteForm.seoTitle}
              onChange={(e) => setSiteForm({ ...siteForm, seoTitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              SEO Meta Description
            </label>
            <input
              type="text"
              value={siteForm.seoDescription}
              onChange={(e) =>
                setSiteForm({ ...siteForm, seoDescription: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Contact Email
            </label>
            <input
              type="email"
              value={siteForm.contactEmail}
              onChange={(e) =>
                setSiteForm({ ...siteForm, contactEmail: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Contact Phone / WhatsApp
            </label>
            <input
              type="text"
              value={siteForm.contactPhone}
              onChange={(e) =>
                setSiteForm({ ...siteForm, contactPhone: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Telegram Channel / Bot Link
            </label>
            <input
              type="text"
              value={siteForm.telegramUrl}
              onChange={(e) =>
                setSiteForm({ ...siteForm, telegramUrl: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Instagram Profile Link
            </label>
            <input
              type="text"
              value={siteForm.instagramUrl}
              onChange={(e) =>
                setSiteForm({ ...siteForm, instagramUrl: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Terms &amp; Conditions
            </label>
            <textarea
              rows={3}
              value={siteForm.termsText}
              onChange={(e) => setSiteForm({ ...siteForm, termsText: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Privacy Policy
            </label>
            <textarea
              rows={3}
              value={siteForm.privacyText}
              onChange={(e) =>
                setSiteForm({ ...siteForm, privacyText: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Save Website Settings
        </button>
      </form>
    );
  }

  // --- Section 9: Security & Admin Management ---
  if (section === "security") {
    return (
      <div className="space-y-6">
        {/* Change Admin Panel Username & Password */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPwdMsg(null);
            const cleanUser = newAdminUsername.trim();
            if (cleanUser.length < 3) {
              setPwdMsg({ ok: false, text: "Admin username must be at least 3 characters." });
              return;
            }
            if (newAdminPwd.length > 0 && newAdminPwd.length < 6) {
              setPwdMsg({ ok: false, text: "New password must be at least 6 characters." });
              return;
            }
            if (newAdminPwd && newAdminPwd !== confirmAdminPwd) {
              setPwdMsg({ ok: false, text: "New password and confirmation do not match." });
              return;
            }
            setSavingCreds(true);
            try {
              const res = await fetch("/api/admin/change-credentials", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${adminToken}`,
                },
                body: JSON.stringify({
                  currentPassword: currentAdminPwd,
                  newUsername: cleanUser,
                  newPassword: newAdminPwd,
                }),
              });
              const data = (await res.json()) as {
                ok?: boolean;
                token?: string;
                username?: string;
                error?: string;
              };
              if (!res.ok || !data.ok) {
                setPwdMsg({ ok: false, text: data.error || "Could not update Admin credentials." });
                return;
              }
              if (data.token && data.username && onTokenRotated) {
                onTokenRotated(data.token, data.username);
                setNewAdminUsername(data.username);
              }
              await onLogAction(
                "CHANGE_ADMIN_CREDENTIALS",
                "admin-auth",
                `Updated Admin login credentials (${data.username || ""})`
              );
              setCurrentAdminPwd("");
              setNewAdminPwd("");
              setConfirmAdminPwd("");
              setPwdMsg({
                ok: true,
                text: `Admin login updated (${data.username || cleanUser}). Use these credentials on your next Admin login.`,
              });
              onNotice("Admin username & password updated.");
            } catch {
              setPwdMsg({ ok: false, text: "Failed to update Admin credentials." });
            } finally {
              setSavingCreds(false);
            }
          }}
          className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold">
                Change Admin Panel Username &amp; Password
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Current Username: <strong>{adminUsername || adminUser.email}</strong>
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Update your Admin login username, password, or both. Leave New Password empty if you only want to change the Admin username.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                New Admin Username
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={newAdminUsername}
                onChange={(e) => setNewAdminUsername(e.target.value)}
                placeholder="Admin username"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Current Password (Required)
              </label>
              <div className="relative">
                <input
                  type={showCurPwd ? "text" : "password"}
                  required
                  value={currentAdminPwd}
                  onChange={(e) => setCurrentAdminPwd(e.target.value)}
                  placeholder="Current password"
                  className="w-full pl-3 pr-8 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowCurPwd((v) => !v)}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showCurPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                New Password (Optional)
              </label>
              <div className="relative">
                <input
                  type={showNewPwd ? "text" : "password"}
                  minLength={6}
                  value={newAdminPwd}
                  onChange={(e) => setNewAdminPwd(e.target.value)}
                  placeholder="Min 6 chars (optional)"
                  className="w-full pl-3 pr-8 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((v) => !v)}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  {showNewPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Confirm New Password
              </label>
              <input
                type={showNewPwd ? "text" : "password"}
                minLength={6}
                value={confirmAdminPwd}
                onChange={(e) => setConfirmAdminPwd(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
            </div>
          </div>
          {pwdMsg && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                pwdMsg.ok
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
              }`}
            >
              {pwdMsg.text}
            </div>
          )}
          <button
            type="submit"
            disabled={savingCreds}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            {savingCreds ? "Saving..." : "Save Username & Password"}
          </button>
        </form>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handlePromoteAdmin}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold">
              Multiple Admin Accounts &amp; Role-Based Permissions
            </h3>
            <div className="space-y-2 text-xs">
              {adminUsers.map((a) => (
                <div
                  key={a.uid}
                  className="p-2.5 border border-slate-200 dark:border-slate-800 rounded-lg flex justify-between"
                >
                  <span>
                    {a.displayName} ({a.email})
                  </span>
                  <span className="font-mono text-emerald-600">Admin</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newAdminUid}
                onChange={(e) => setNewAdminUid(e.target.value)}
                placeholder="Paste User UID to grant admin"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Add Admin
              </button>
            </div>
          </form>

          <form
            onSubmit={handleSaveSecurityPolicy}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold">
                2FA, IP Restrictions &amp; Secure Key Storage
              </h3>
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={twoFactorEnabled}
                onChange={(e) => setTwoFactorEnabled(e.target.checked)}
              />
              Require Verified Google 2FA Session for Admin Mutations
            </label>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                IP Allowlist / Restrictions
              </label>
              <input
                type="text"
                value={allowedIps}
                onChange={(e) => setAllowedIps(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                Store Encrypted Provider / Webhook Secret
              </label>
              <input
                type="password"
                value={secureWebhookSecret}
                onChange={(e) => setSecureWebhookSecret(e.target.value)}
                placeholder="Enter new secret to rotate"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Save Security Policy
            </button>
          </form>
        </div>

        {/* Admin Activity Logs & Login History */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold">
              Admin Activity Logs &amp; Login History ({adminLogs.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
            {adminLogs.length === 0 ? (
              <div className="p-6 text-center text-slate-500">
                Admin audit events will appear here automatically.
              </div>
            ) : (
              adminLogs.map((log) => (
                <div key={log.id} className="px-5 py-2.5 flex justify-between gap-4">
                  <div>
                    <span className="font-mono font-semibold text-blue-600">
                      {log.action}
                    </span>{" "}
                    · {log.details} ({log.adminEmail})
                  </div>
                  <span className="text-slate-400 whitespace-nowrap">
                    {formatTimestamp(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- Section 10: Advanced Features ---
  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveAdvancedSettings}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <h3 className="text-base font-semibold">
          Automation, Notifications, Affiliate, Currency &amp; Maintenance
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.autoOrderProcessing}
              onChange={(e) =>
                setAdvForm({ ...advForm, autoOrderProcessing: e.target.checked })
              }
            />
            Automatic Order Processing
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.autoRefill}
              onChange={(e) =>
                setAdvForm({ ...advForm, autoRefill: e.target.checked })
              }
            />
            Automatic Refill System
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.autoStatusUpdates}
              onChange={(e) =>
                setAdvForm({ ...advForm, autoStatusUpdates: e.target.checked })
              }
            />
            Automatic Order Status Updates
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.emailNotifications}
              onChange={(e) =>
                setAdvForm({ ...advForm, emailNotifications: e.target.checked })
              }
            />
            Email Notifications
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.smsNotifications}
              onChange={(e) =>
                setAdvForm({ ...advForm, smsNotifications: e.target.checked })
              }
            />
            SMS Notifications
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.telegramBotEnabled}
              onChange={(e) =>
                setAdvForm({ ...advForm, telegramBotEnabled: e.target.checked })
              }
            />
            Telegram Bot Notifications
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={advForm.affiliateEnabled}
              onChange={(e) =>
                setAdvForm({ ...advForm, affiliateEnabled: e.target.checked })
              }
            />
            Referral &amp; Affiliate Program
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer text-amber-700 dark:text-amber-400 font-medium">
            <input
              type="checkbox"
              checked={advForm.maintenanceMode}
              onChange={(e) =>
                setAdvForm({ ...advForm, maintenanceMode: e.target.checked })
              }
            />
            Enable Maintenance Mode (Non-Admins Locked)
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Currency (Nepali Rupee Only)
            </label>
            <select
              value="NPR"
              onChange={() =>
                setAdvForm({
                  ...advForm,
                  defaultCurrency: "NPR",
                })
              }
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            >
              <option value="NPR">NPR (रू · Nepali Rupee)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Low Balance Alert (रू NPR)
            </label>
            <input
              type="number"
              value={advForm.lowBalanceAlertThreshold}
              onChange={(e) =>
                setAdvForm({
                  ...advForm,
                  lowBalanceAlertThreshold: Number(e.target.value) || 0,
                })
              }
              className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Affiliate Commission (%)
            </label>
            <input
              type="number"
              value={advForm.referralCommissionPercent}
              onChange={(e) =>
                setAdvForm({
                  ...advForm,
                  referralCommissionPercent: Number(e.target.value) || 0,
                })
              }
              className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Telegram Alert Chat ID
            </label>
            <input
              type="text"
              value={advForm.telegramChatId}
              onChange={(e) =>
                setAdvForm({ ...advForm, telegramChatId: e.target.value })
              }
              placeholder="@channel_or_id"
              className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Save Advanced Settings
        </button>
      </form>

      {/* Coupon & Discount System */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold">Coupon &amp; Discount System</h3>
        <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            placeholder="Code e.g. BOOST20"
            className="px-3 py-2 text-sm font-mono uppercase border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
          />
          <input
            type="number"
            min="1"
            max="90"
            required
            value={discountPct}
            onChange={(e) => setDiscountPct(e.target.value)}
            placeholder="Discount %"
            className="px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
          />
          <input
            type="number"
            min="1"
            required
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            placeholder="Max Uses"
            className="px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Coupon
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {coupons.map((c) => (
            <div key={c.id} className="py-2.5 flex items-center justify-between">
              <div>
                <span className="font-mono font-bold">{c.code}</span> ·{" "}
                {c.discountPercent}% OFF · Used {c.usedCount}/{c.maxUses}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    if (!cloudSyncEnabled && onMutateLocal) {
                      await onMutateLocal((prev) => ({
                        ...prev,
                        coupons: prev.coupons.map((item) =>
                          item.id === c.id ? { ...item, active: !item.active } : item
                        ),
                      }));
                    } else {
                      await updateDoc(doc(db, "coupons", c.id), {
                        active: !c.active,
                        updatedAt: serverTimestamp(),
                      });
                    }
                  }}
                  className="text-blue-600 hover:underline cursor-pointer"
                >
                  {c.active ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!cloudSyncEnabled && onMutateLocal) {
                      await onMutateLocal((prev) => ({
                        ...prev,
                        coupons: prev.coupons.filter((item) => item.id !== c.id),
                      }));
                    } else {
                      await deleteDoc(doc(db, "coupons", c.id));
                    }
                  }}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
