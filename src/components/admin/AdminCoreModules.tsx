import React, { useMemo, useState } from "react";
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
  Copy,
  Download,
  Edit3,
  KeyRound,
  Mail,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { db, handleFirestoreError, OperationType, resetUserPasswordEmail } from "../../firebase";
import { ALL_PLATFORMS } from "../../data/smmServices";
import {
  BLUEPRINT_LIMITS,
  BoostOrder,
  CurrencyCode,
  OrderStatus,
  PaymentRequest,
  SmmService,
  UserAccount,
} from "../../types";
import { formatMoney, formatRatePer1k, formatTimestamp } from "../../utils/currency";
import { LocalWorkspaceMutator } from "../../utils/adminLocalStore";

interface AdminCoreProps {
  section: "dashboard" | "users" | "services" | "orders";
  users: UserAccount[];
  orders: BoostOrder[];
  paymentRequests?: PaymentRequest[];
  services: SmmService[];
  currency: CurrencyCode;
  adminUser: UserAccount;
  adminToken?: string;
  cloudSyncEnabled: boolean;
  onMutateLocal?: LocalWorkspaceMutator;
  onJumpToPayments?: () => void;
  onLogAction: (action: string, target: string, details: string) => Promise<void>;
  onNotice: (msg: string) => void;
}

export const AdminCoreModules: React.FC<AdminCoreProps> = ({
  section,
  users,
  orders,
  paymentRequests = [],
  services,
  currency,
  adminUser,
  adminToken = "",
  cloudSyncEnabled,
  onMutateLocal,
  onJumpToPayments,
  onLogAction,
  onNotice,
}) => {
  // User Management State
  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState<"All" | "Active" | "Blocked">("All");
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [showAddUser, setShowAddUser] = useState(false);
  const [balanceModalUser, setBalanceModalUser] = useState<UserAccount | null>(null);
  const [balanceDelta, setBalanceDelta] = useState("100");
  const [balanceOp, setBalanceOp] = useState<"add" | "deduct">("add");
  const [balanceNote, setBalanceNote] = useState("Admin adjustment");
  const [historyUser, setHistoryUser] = useState<UserAccount | null>(null);
  const [resetPassUser, setResetPassUser] = useState<UserAccount | null>(null);
  const [resetPassValue, setResetPassValue] = useState("");
  const [resetPassLoading, setResetPassLoading] = useState(false);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserBalance, setNewUserBalance] = useState("0");
  const [newUserRole, setNewUserRole] = useState<"user" | "admin">("user");

  // Services Management State
  const [svcSearch, setSvcSearch] = useState("");
  const [showSvcModal, setShowSvcModal] = useState(false);
  const [editingSvc, setEditingSvc] = useState<SmmService | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [svcForm, setSvcForm] = useState({
    name: "",
    platform: "Instagram",
    category: "Followers",
    ratePer1k: "250",
    min: "50",
    max: "100000",
    avgTime: "10 mins",
    speed: "25K / day",
    refill: "30-Day Refill",
    dripFeed: true,
    status: "Active" as "Active" | "Inactive",
    description: "",
  });

  // Orders Management State
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<"All" | OrderStatus>("All");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkOrderStatus, setBulkOrderStatus] = useState<OrderStatus>("Completed");

  // Dashboard Metrics
  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let pending = 0;
    let completed = 0;
    let cancelled = 0;
    let totalRevenue = 0;
    let todayRevenue = 0;

    const platformRevenue: Record<string, number> = {};

    for (const o of orders) {
      if (o.status === "Pending" || o.status === "Processing" || o.status === "In Progress") {
        pending += 1;
      } else if (o.status === "Completed") {
        completed += 1;
      } else if (o.status === "Cancelled") {
        cancelled += 1;
      }
      if (o.status !== "Cancelled") {
        totalRevenue += o.charge || 0;
        platformRevenue[o.platform] = (platformRevenue[o.platform] || 0) + (o.charge || 0);
        if (
          o.createdAt &&
          typeof o.createdAt === "object" &&
          "toDate" in o.createdAt &&
          typeof (o.createdAt as { toDate: () => Date }).toDate === "function"
        ) {
          if ((o.createdAt as { toDate: () => Date }).toDate().getTime() >= startOfToday) {
            todayRevenue += o.charge || 0;
          }
        }
      }
    }

    const chartData = Object.entries(platformRevenue)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      totalUsers: users.length,
      totalOrders: orders.length,
      pending,
      completed,
      cancelled,
      totalRevenue,
      todayRevenue,
      chartData,
    };
  }, [users, orders]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStatusFilter !== "All" && (u.status || "Active") !== userStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  const filteredCustomServices = useMemo(() => {
    const q = svcSearch.trim().toLowerCase();
    return services.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.platform.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [services, svcSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== "All" && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.userId.toLowerCase().includes(q) ||
        o.serviceName.toLowerCase().includes(q) ||
        o.link.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const exportUsersCsv = () => {
    const header = "UID,Display Name,Email,Balance NPR,Total Spent NPR,Total Orders,Role,Status\n";
    const rows = users
      .map(
        (u) =>
          `"${u.uid}","${u.displayName.replace(/"/g, '""')}","${u.email}",${u.balance},${u.totalSpent},${u.totalOrders},"${u.role}","${u.status || "Active"}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vervescale-users-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- Handlers ---
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = `usr_${Date.now().toString(36)}`;
    const bal = Math.max(0, parseFloat(newUserBalance) || 0);
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        users: [
          {
            uid,
            displayName: newUserName.trim().slice(0, 120),
            email: newUserEmail.trim().slice(0, 160),
            photoURL: "",
            balance: bal,
            totalSpent: 0,
            totalOrders: 0,
            role: newUserRole,
            status: "Active",
            referralCode: uid.slice(-6).toUpperCase(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          ...prev.users,
        ],
      }));
      await onLogAction("CREATE_USER", uid, `Added user ${newUserEmail.trim()}`);
      setShowAddUser(false);
      setNewUserName("");
      setNewUserEmail("");
      setNewUserBalance("0");
      onNotice("User profile created.");
      return;
    }
    try {
      await setDoc(doc(db, "users", uid), {
        uid,
        displayName: newUserName.trim().slice(0, 120),
        email: newUserEmail.trim().slice(0, 160),
        photoURL: "",
        balance: bal,
        totalSpent: 0,
        totalOrders: 0,
        role: newUserRole,
        status: "Active",
        referralCode: uid.slice(-6).toUpperCase(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await onLogAction("CREATE_USER", uid, `Added user ${newUserEmail.trim()}`);
      setShowAddUser(false);
      setNewUserName("");
      setNewUserEmail("");
      setNewUserBalance("0");
      onNotice("User profile created.");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === editingUser.uid
            ? {
                ...u,
                displayName: editingUser.displayName.slice(0, 120),
                role: editingUser.role,
                status: editingUser.status || "Active",
                updatedAt: new Date().toISOString(),
              }
            : u
        ),
      }));
      await onLogAction(
        "UPDATE_USER",
        editingUser.uid,
        `Updated role=${editingUser.role}, status=${editingUser.status}`
      );
      setEditingUser(null);
      onNotice("User details updated.");
      return;
    }
    try {
      await updateDoc(doc(db, "users", editingUser.uid), {
        displayName: editingUser.displayName.slice(0, 120),
        role: editingUser.role,
        status: editingUser.status || "Active",
        updatedAt: serverTimestamp(),
      });
      if (editingUser.role === "admin") {
        await setDoc(doc(db, "admins", editingUser.uid), {
          email: editingUser.email,
          addedBy: adminUser.uid,
        });
      }
      await onLogAction(
        "UPDATE_USER",
        editingUser.uid,
        `Updated role=${editingUser.role}, status=${editingUser.status}`
      );
      setEditingUser(null);
      onNotice("User details updated.");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${editingUser.uid}`);
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceModalUser) return;
    const delta = Math.abs(parseFloat(balanceDelta) || 0);
    if (delta <= 0) return;

    if (!cloudSyncEnabled && onMutateLocal) {
      const txId = `tx_${Date.now().toString(36)}`;
      await onMutateLocal((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.uid !== balanceModalUser.uid) return u;
          const nextBal =
            balanceOp === "add"
              ? Number((u.balance + delta).toFixed(4))
              : Math.max(0, Number((u.balance - delta).toFixed(4)));
          return { ...u, balance: nextBal, updatedAt: new Date().toISOString() };
        }),
        transactions: [
          {
            id: txId,
            userId: balanceModalUser.uid,
            type: balanceOp === "add" ? "deposit" : "refund",
            amount: delta,
            description: `Admin ${balanceOp === "add" ? "Credit" : "Deduction"}: ${balanceNote}`.slice(
              0,
              BLUEPRINT_LIMITS.TX_DESC_MAX
            ),
            referenceId: txId,
            createdAt: new Date().toISOString(),
          },
          ...prev.transactions,
        ],
      }));
      await onLogAction(
        "ADJUST_BALANCE",
        balanceModalUser.uid,
        `${balanceOp === "add" ? "+" : "-"}रू ${delta} (${balanceNote})`
      );
      setBalanceModalUser(null);
      onNotice("User wallet balance updated.");
      return;
    }

    const userRef = doc(db, "users", balanceModalUser.uid);
    const txRef = doc(collection(db, "transactions"));

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) return;
        const curr = Number(snap.data().balance ?? 0);
        const nextBal =
          balanceOp === "add"
            ? Number((curr + delta).toFixed(4))
            : Math.max(0, Number((curr - delta).toFixed(4)));
        tx.update(userRef, {
          balance: nextBal,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: balanceModalUser.uid,
          type: balanceOp === "add" ? "deposit" : "refund",
          amount: delta,
          description: `Admin ${balanceOp === "add" ? "Credit" : "Deduction"}: ${balanceNote}`.slice(
            0,
            BLUEPRINT_LIMITS.TX_DESC_MAX
          ),
          referenceId: txRef.id,
          createdAt: serverTimestamp(),
        });
      });
      await onLogAction(
        "ADJUST_BALANCE",
        balanceModalUser.uid,
        `${balanceOp === "add" ? "+" : "-"}रू ${delta} (${balanceNote})`
      );
      setBalanceModalUser(null);
      onNotice("User wallet balance updated.");
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${balanceModalUser.uid}`);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.uid !== uid),
      }));
      await onLogAction("DELETE_USER", uid, "Removed user account record");
      onNotice("User record deleted.");
      return;
    }
    try {
      await deleteDoc(doc(db, "users", uid));
      await onLogAction("DELETE_USER", uid, "Removed user account record");
      onNotice("User record deleted.");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  };

  const handleSendUserResetEmail = async (u: UserAccount) => {
    setResetPassLoading(true);
    try {
      await resetUserPasswordEmail(u.email);
      await onLogAction("SEND_PASSWORD_RESET_EMAIL", u.uid, `Sent Firebase reset email to ${u.email}`);
      onNotice(`Password reset link sent to ${u.email}.`);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not send password reset email.";
      onNotice(msg);
    } finally {
      setResetPassLoading(false);
    }
  };

  const handleSetUserResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassUser) return;
    if (resetPassValue.length < 6) {
      onNotice("New password must be at least 6 characters.");
      return;
    }
    setResetPassLoading(true);
    try {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(resetPassUser.uid)}/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            email: resetPassUser.email,
            newPassword: resetPassValue,
          }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotice(data.error || "Failed to reset user password.");
        return;
      }
      await onLogAction(
        "RESET_USER_PASSWORD",
        resetPassUser.uid,
        `Reset password for ${resetPassUser.email}`
      );
      setResetPassValue("");
      setResetPassUser(null);
      onNotice(`Password reset saved for ${resetPassUser.email}.`);
    } catch {
      onNotice("Could not reach server to save password reset.");
    } finally {
      setResetPassLoading(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = parseFloat(svcForm.ratePer1k) || 1;
    const min = parseInt(svcForm.min, 10) || 10;
    const max = Math.max(min, parseInt(svcForm.max, 10) || 10000);
    if (!cloudSyncEnabled && onMutateLocal) {
      if (editingSvc && editingSvc.isCustom) {
        await onMutateLocal((prev) => ({
          ...prev,
          customServices: prev.customServices.map((s) =>
            s.id === editingSvc.id
              ? {
                  ...s,
                  name: svcForm.name.trim().slice(0, 160),
                  platform: svcForm.platform,
                  category: svcForm.category.trim().slice(0, 60),
                  ratePer1k: rate,
                  min,
                  max,
                  avgTime: svcForm.avgTime.trim(),
                  speed: svcForm.speed.trim(),
                  refill: svcForm.refill.trim(),
                  dripFeed: svcForm.dripFeed,
                  status: svcForm.status,
                  description: svcForm.description.trim().slice(0, 400),
                }
              : s
          ),
        }));
        await onLogAction("UPDATE_SERVICE", editingSvc.id, svcForm.name);
        onNotice("Service updated.");
      } else {
        const sid = `svc_${Date.now().toString(36)}`;
        await onMutateLocal((prev) => ({
          ...prev,
          customServices: [
            {
              id: sid,
              name: svcForm.name.trim().slice(0, 160),
              platform: svcForm.platform,
              category: svcForm.category.trim().slice(0, 60),
              ratePer1k: rate,
              min,
              max,
              avgTime: svcForm.avgTime.trim(),
              speed: svcForm.speed.trim(),
              refill: svcForm.refill.trim(),
              dripFeed: svcForm.dripFeed,
              status: svcForm.status,
              providerId: "",
              description: svcForm.description.trim().slice(0, 400),
              createdBy: adminUser.uid,
              isCustom: true,
            },
            ...prev.customServices,
          ],
        }));
        await onLogAction("CREATE_SERVICE", sid, svcForm.name);
        onNotice("New service published.");
      }
      setShowSvcModal(false);
      setEditingSvc(null);
      return;
    }

    try {
      if (editingSvc && editingSvc.isCustom) {
        await updateDoc(doc(db, "services", editingSvc.id), {
          name: svcForm.name.trim().slice(0, 160),
          platform: svcForm.platform,
          category: svcForm.category.trim().slice(0, 60),
          ratePer1k: rate,
          min,
          max,
          avgTime: svcForm.avgTime.trim(),
          speed: svcForm.speed.trim(),
          refill: svcForm.refill.trim(),
          dripFeed: svcForm.dripFeed,
          status: svcForm.status,
          description: svcForm.description.trim().slice(0, 400),
          updatedAt: serverTimestamp(),
        });
        await onLogAction("UPDATE_SERVICE", editingSvc.id, svcForm.name);
        onNotice("Service updated.");
      } else {
        const sRef = doc(collection(db, "services"));
        await setDoc(sRef, {
          name: svcForm.name.trim().slice(0, 160),
          platform: svcForm.platform,
          category: svcForm.category.trim().slice(0, 60),
          ratePer1k: rate,
          min,
          max,
          avgTime: svcForm.avgTime.trim(),
          speed: svcForm.speed.trim(),
          refill: svcForm.refill.trim(),
          dripFeed: svcForm.dripFeed,
          status: svcForm.status,
          providerId: "",
          description: svcForm.description.trim().slice(0, 400),
          createdBy: adminUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await onLogAction("CREATE_SERVICE", sRef.id, svcForm.name);
        onNotice("New service published.");
      }
      setShowSvcModal(false);
      setEditingSvc(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "services");
    }
  };

  const handleBulkImportServices = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    if (!cloudSyncEnabled && onMutateLocal) {
      const imported: SmmService[] = [];
      for (const [idx, line] of lines.slice(0, 40).entries()) {
        const [plat, cat, nm, rateStr, minStr, maxStr, spd] = line
          .split("|")
          .map((p) => p.trim());
        if (!plat || !nm) continue;
        const minVal = Math.max(1, parseInt(minStr || "50", 10) || 50);
        const maxVal = Math.max(minVal, parseInt(maxStr || "50000", 10) || 50000);
        imported.push({
          id: `svc_${Date.now().toString(36)}_${idx}`,
          name: nm.slice(0, 160),
          platform: plat.slice(0, 40),
          category: (cat || "General").slice(0, 60),
          ratePer1k: Math.max(0.001, parseFloat(rateStr || "1.5") || 1.5),
          min: minVal,
          max: maxVal,
          avgTime: "10 mins",
          speed: (spd || "20K / day").slice(0, 60),
          refill: "30-Day Refill",
          dripFeed: true,
          status: "Active",
          providerId: "",
          description: "Imported via Admin Bulk Service Importer.",
          createdBy: adminUser.uid,
          isCustom: true,
        });
      }
      await onMutateLocal((prev) => ({
        ...prev,
        customServices: [...imported, ...prev.customServices],
      }));
      await onLogAction("BULK_IMPORT_SERVICES", "services", `Imported ${imported.length} services`);
      setBulkText("");
      setShowBulkImport(false);
      onNotice(`Imported ${imported.length} services.`);
      return;
    }

    const batch = writeBatch(db);
    let count = 0;
    for (const line of lines.slice(0, 40)) {
      const [plat, cat, nm, rateStr, minStr, maxStr, spd] = line
        .split("|")
        .map((p) => p.trim());
      if (!plat || !nm) continue;
      const sRef = doc(collection(db, "services"));
      const minVal = Math.max(1, parseInt(minStr || "50", 10) || 50);
      const maxVal = Math.max(minVal, parseInt(maxStr || "50000", 10) || 50000);
      batch.set(sRef, {
        name: nm.slice(0, 160),
        platform: plat.slice(0, 40),
        category: (cat || "General").slice(0, 60),
        ratePer1k: Math.max(0.001, parseFloat(rateStr || "1.5") || 1.5),
        min: minVal,
        max: maxVal,
        avgTime: "10 mins",
        speed: (spd || "20K / day").slice(0, 60),
        refill: "30-Day Refill",
        dripFeed: true,
        status: "Active",
        providerId: "",
        description: "Imported via Admin Bulk Service Importer.",
        createdBy: adminUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    try {
      await batch.commit();
      await onLogAction("BULK_IMPORT_SERVICES", "services", `Imported ${count} services`);
      setBulkText("");
      setShowBulkImport(false);
      onNotice(`Imported ${count} services.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "services");
    }
  };

  const handleUpdateOrderStatus = async (order: BoostOrder, nextStatus: OrderStatus) => {
    if (!cloudSyncEnabled && onMutateLocal) {
      await onMutateLocal((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: nextStatus,
                remains:
                  nextStatus === "Completed"
                    ? 0
                    : nextStatus === "Cancelled"
                    ? o.quantity
                    : o.remains,
                updatedAt: new Date().toISOString(),
              }
            : o
        ),
        users:
          nextStatus === "Cancelled" && order.status !== "Cancelled" && order.charge > 0
            ? prev.users.map((u) =>
                u.uid === order.userId
                  ? { ...u, balance: Number((u.balance + order.charge).toFixed(4)) }
                  : u
              )
            : prev.users,
      }));
      await onLogAction("UPDATE_ORDER", order.id, `Status changed to ${nextStatus}`);
      onNotice(`Order #${order.id.slice(0, 8)} marked ${nextStatus}.`);
      return;
    }

    try {
      if (nextStatus === "Cancelled" && order.status !== "Cancelled") {
        await runTransaction(db, async (tx) => {
          const uRef = doc(db, "users", order.userId);
          const uSnap = await tx.get(uRef);
          tx.update(doc(db, "orders", order.id), {
            status: "Cancelled",
            remains: order.quantity,
            updatedAt: serverTimestamp(),
          });
          if (uSnap.exists() && order.charge > 0) {
            const bal = Number(uSnap.data().balance ?? 0);
            tx.update(uRef, {
              balance: Number((bal + order.charge).toFixed(4)),
              updatedAt: serverTimestamp(),
            });
            const tRef = doc(collection(db, "transactions"));
            tx.set(tRef, {
              userId: order.userId,
              type: "refund",
              amount: order.charge,
              description: `Admin cancelled order #${order.id.slice(0, 8)}`.slice(0, 200),
              referenceId: order.id,
              createdAt: serverTimestamp(),
            });
          }
        });
      } else {
        await updateDoc(doc(db, "orders", order.id), {
          status: nextStatus,
          remains: nextStatus === "Completed" ? 0 : order.remains,
          updatedAt: serverTimestamp(),
        });
      }
      await onLogAction("UPDATE_ORDER", order.id, `Status changed to ${nextStatus}`);
      onNotice(`Order #${order.id.slice(0, 8)} marked ${nextStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleBulkOrderApply = async () => {
    if (selectedOrderIds.length === 0) return;
    if (!cloudSyncEnabled && onMutateLocal) {
      const idSet = new Set(selectedOrderIds);
      await onMutateLocal((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          idSet.has(o.id)
            ? {
                ...o,
                status: bulkOrderStatus,
                remains: bulkOrderStatus === "Completed" ? 0 : o.remains,
                updatedAt: new Date().toISOString(),
              }
            : o
        ),
      }));
      await onLogAction(
        "BULK_ORDER_UPDATE",
        `${selectedOrderIds.length} orders`,
        `Set status=${bulkOrderStatus}`
      );
      setSelectedOrderIds([]);
      onNotice(`Updated ${selectedOrderIds.length} orders to ${bulkOrderStatus}.`);
      return;
    }

    const batch = writeBatch(db);
    for (const oid of selectedOrderIds) {
      batch.update(doc(db, "orders", oid), {
        status: bulkOrderStatus,
        remains: bulkOrderStatus === "Completed" ? 0 : undefined,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      await onLogAction(
        "BULK_ORDER_UPDATE",
        `${selectedOrderIds.length} orders`,
        `Set status=${bulkOrderStatus}`
      );
      setSelectedOrderIds([]);
      onNotice(`Updated ${selectedOrderIds.length} orders to ${bulkOrderStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, "orders");
    }
  };

  // --- Render Section 1: Dashboard ---
  if (section === "dashboard") {
    const maxPlatformRev = Math.max(1, ...stats.chartData.map((c) => c[1]));
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Users</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
              {stats.totalUsers.toLocaleString()}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Orders</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
              {stats.totalOrders.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {stats.pending} Pending · {stats.completed} Completed · {stats.cancelled} Cancelled
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Revenue</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600">
              {formatMoney(stats.totalRevenue, currency)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Today&apos;s Revenue</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-600">
              {formatMoney(stats.todayRevenue, currency)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Sales Analytics Chart */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Revenue by Social Platform</h3>
              <button
                type="button"
                onClick={exportUsersCsv}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Users CSV
              </button>
            </div>
            {stats.chartData.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Revenue chart populates automatically as orders are placed.
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                {stats.chartData.map(([plat, rev]) => {
                  const pct = Math.max(6, Math.round((rev / maxPlatformRev) * 100));
                  return (
                    <div key={plat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {plat}
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatMoney(rev, currency)}
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Orders */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Recent Platform Orders</h3>
              <span className="text-xs text-slate-500">Latest 8 orders</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {orders.slice(0, 8).map((ord) => (
                <div
                  key={ord.id}
                  className="px-5 py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ord.serviceName}
                    </div>
                    <div className="text-slate-500 truncate">
                      #{ord.id.slice(0, 8)} · User {ord.userId.slice(0, 8)} · Qty{" "}
                      {ord.quantity.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-semibold tabular-nums">
                      {formatMoney(ord.charge, currency)}
                    </div>
                    <div className="text-slate-500">{ord.status}</div>
                  </div>
                </div>
              ))}
              {orders.length === 0 && (
                <div className="p-8 text-center text-slate-500">No orders yet.</div>
              )}
            </div>
          </div>
        </div>

        {/* Recent User Added Payments Banner / Card on Dashboard */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">
                User Added Payments ({paymentRequests.length})
              </h3>
              <p className="text-xs text-slate-500">
                Deposits submitted by users appear here for Admin verification
              </p>
            </div>
            {onJumpToPayments && (
              <button
                type="button"
                onClick={onJumpToPayments}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Open Payment Approvals
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {paymentRequests.length === 0 ? (
              <div className="p-6 text-center text-slate-500">
                No user payments submitted yet.
              </div>
            ) : (
              paymentRequests.slice(0, 6).map((req) => (
                <div
                  key={req.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {req.userDisplayName || req.userEmail} ({req.userEmail})
                    </div>
                    <div className="text-slate-500">
                      {req.method} · Ref:{" "}
                      <span className="font-mono">{req.referenceCode}</span> ·{" "}
                      {formatTimestamp(req.createdAt)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold tabular-nums">
                      {formatMoney(req.amount, currency)}
                    </div>
                    <div
                      className={`font-semibold ${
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
      </div>
    );
  }

  // --- Render Section 2: User Management ---
  if (section === "users") {
    const userOrdersList = historyUser
      ? orders.filter((o) => o.userId === historyUser.uid)
      : [];
    const totalUsersBalance = users.reduce((sum, u) => sum + (u.balance || 0), 0);

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Registered User IDs</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
              {users.length.toLocaleString()}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Balance Across All IDs</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-600">
              {formatMoney(totalUsersBalance, currency)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500">Filtered User IDs Shown</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
              {filteredUsers.length.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search user name, email, or User ID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["All", "Active", "Blocked"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setUserStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  userStatusFilter === st
                    ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {st}
              </button>
            ))}
            <button
              type="button"
              onClick={exportUsersCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setShowAddUser(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add User
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">User &amp; ID</th>
                  <th className="py-3 px-4 text-right">ID Balance (NPR)</th>
                  <th className="py-3 px-4 text-right">Spent · Orders</th>
                  <th className="py-3 px-4">Role · Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {u.displayName}
                      </div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                        <span>ID: {u.uid}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(u.uid);
                            setCopiedUid(u.uid);
                            onNotice(`Copied ID ${u.uid}`);
                            setTimeout(() => setCopiedUid(null), 1500);
                          }}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          title="Copy User ID"
                        >
                          {copiedUid === u.uid ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-blue-600">
                      {formatMoney(u.balance, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {formatMoney(u.totalSpent, currency)} · {u.totalOrders} orders
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-medium">{u.role}</span> ·{" "}
                      <span
                        className={
                          (u.status || "Active") === "Blocked"
                            ? "text-red-600 font-semibold"
                            : "text-emerald-600 font-semibold"
                        }
                      >
                        {u.status || "Active"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setBalanceModalUser(u)}
                        className="px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                      >
                        Balance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetPassUser(u);
                          setResetPassValue("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        Reset Pass
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryUser(u)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                      >
                        Orders
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUser({ ...u, status: u.status || "Active" })}
                        className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        title="Edit user"
                      >
                        <Edit3 className="w-3.5 h-3.5 inline" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u.uid)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Delete user"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modals for User Management */}
        {showAddUser && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleAddUser}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">Add User Account</h3>
                <button type="button" onClick={() => setShowAddUser(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Display Name"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Initial Balance (NPR)"
                  value={newUserBalance}
                  onChange={(e) => setNewUserBalance(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as "user" | "admin")}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Create User
              </button>
            </form>
          </div>
        )}

        {editingUser && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveUserEdit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">Edit User: {editingUser.email}</h3>
                <button type="button" onClick={() => setEditingUser(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                value={editingUser.displayName}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, displayName: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={editingUser.role}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      role: e.target.value as "user" | "admin",
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
                <select
                  value={editingUser.status}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      status: e.target.value as "Active" | "Blocked",
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                >
                  <option value="Active">Active</option>
                  <option value="Blocked">Blocked</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          </div>
        )}

        {balanceModalUser && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleAdjustBalance}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">
                  Manage Wallet: {balanceModalUser.displayName}
                </h3>
                <button type="button" onClick={() => setBalanceModalUser(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-1">
                <div className="text-slate-500 font-mono break-all">
                  User ID: {balanceModalUser.uid}
                </div>
                <div className="text-slate-500">
                  Current ID Balance:{" "}
                  <span className="font-mono font-bold text-blue-600">
                    {formatMoney(balanceModalUser.balance, currency)}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBalanceOp("add")}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    balanceOp === "add"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "border-slate-300 dark:border-slate-700"
                  }`}
                >
                  Add Balance (+)
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceOp("deduct")}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    balanceOp === "deduct"
                      ? "bg-red-600 text-white border-red-600"
                      : "border-slate-300 dark:border-slate-700"
                  }`}
                >
                  Deduct Balance (-)
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={balanceDelta}
                onChange={(e) => setBalanceDelta(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <input
                type="text"
                required
                value={balanceNote}
                onChange={(e) => setBalanceNote(e.target.value)}
                placeholder="Reason / Note"
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Apply Balance Update
              </button>
            </form>
          </div>
        )}

        {resetPassUser && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">
                  Reset User Password
                </h3>
                <button
                  type="button"
                  onClick={() => setResetPassUser(null)}
                  className="cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs space-y-1">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {resetPassUser.displayName} ({resetPassUser.email})
                </div>
                <div className="font-mono text-slate-500 break-all">
                  User ID: {resetPassUser.uid}
                </div>
                <div className="text-slate-500">
                  ID Balance:{" "}
                  <strong className="font-mono text-blue-600">
                    {formatMoney(resetPassUser.balance, currency)}
                  </strong>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Option 1: Send Password Reset Link to Email
                </div>
                <button
                  type="button"
                  disabled={resetPassLoading}
                  onClick={() => handleSendUserResetEmail(resetPassUser)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  Send Reset Email to {resetPassUser.email}
                </button>
              </div>

              <form
                onSubmit={handleSetUserResetPassword}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Option 2: Set Reset Password for User ID
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  value={resetPassValue}
                  onChange={(e) => setResetPassValue(e.target.value)}
                  placeholder="Enter new password (min 6 chars)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={resetPassLoading}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {resetPassLoading ? "Updating..." : "Save Reset Password"}
                </button>
              </form>
            </div>
          </div>
        )}

        {historyUser && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-base font-semibold">
                    Order History — {historyUser.displayName} ({userOrdersList.length})
                  </h3>
                  <div className="text-xs text-slate-500 font-mono">
                    ID: {historyUser.uid} · Balance:{" "}
                    {formatMoney(historyUser.balance, currency)}
                  </div>
                </div>
                <button type="button" onClick={() => setHistoryUser(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              {userOrdersList.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No orders placed by this user yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {userOrdersList.map((o) => (
                    <div key={o.id} className="py-2.5 flex justify-between gap-4">
                      <div>
                        <div className="font-medium">{o.serviceName}</div>
                        <div className="text-slate-500">
                          {o.link} · Qty {o.quantity.toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div>{formatMoney(o.charge, currency)}</div>
                        <div className="text-slate-500">{o.status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- Render Section 3: Services Management ---
  if (section === "services") {
    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
              placeholder="Search services..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulkImport(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Bulk Service Import
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingSvc(null);
                setSvcForm({
                  name: "",
                  platform: "Instagram",
                  category: "Followers",
                  ratePer1k: "250",
                  min: "50",
                  max: "100000",
                  avgTime: "10 mins",
                  speed: "25K / day",
                  refill: "30-Day Refill",
                  dripFeed: true,
                  status: "Active",
                  description: "",
                });
                setShowSvcModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-600 text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Service
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Platform · Category</th>
                  <th className="py-3 px-4 text-right">Price / 1K</th>
                  <th className="py-3 px-4 text-right">Min / Max</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCustomServices.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-slate-500">
                        {s.speed} · {s.refill}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {s.platform} · {s.category}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatRatePer1k(s.ratePer1k, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {s.min} / {s.max}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          s.status === "Inactive" ? "text-slate-400" : "text-emerald-600"
                        }
                      >
                        {s.status || "Active"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {s.isCustom ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSvc(s);
                              setSvcForm({
                                name: s.name,
                                platform: s.platform,
                                category: s.category,
                                ratePer1k: String(s.ratePer1k),
                                min: String(s.min),
                                max: String(s.max),
                                avgTime: s.avgTime,
                                speed: s.speed,
                                refill: s.refill,
                                dripFeed: s.dripFeed,
                                status: s.status || "Active",
                                description: s.description,
                              });
                              setShowSvcModal(true);
                            }}
                            className="text-xs text-blue-600 hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!cloudSyncEnabled && onMutateLocal) {
                                await onMutateLocal((prev) => ({
                                  ...prev,
                                  customServices: prev.customServices.filter((item) => item.id !== s.id),
                                }));
                              } else {
                                await deleteDoc(doc(db, "services", s.id));
                              }
                              await onLogAction("DELETE_SERVICE", s.id, s.name);
                              onNotice("Custom service deleted.");
                            }}
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">Built-in</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {showSvcModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveService}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-3"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">
                  {editingSvc ? "Edit Service" : "Add New Service"}
                </h3>
                <button type="button" onClick={() => setShowSvcModal(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Service Name"
                value={svcForm.name}
                onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={svcForm.platform}
                  onChange={(e) => setSvcForm({ ...svcForm, platform: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                >
                  {ALL_PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Category"
                  value={svcForm.category}
                  onChange={(e) => setSvcForm({ ...svcForm, category: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="number"
                  step="0.001"
                  required
                  placeholder="Rate / 1K"
                  value={svcForm.ratePer1k}
                  onChange={(e) => setSvcForm({ ...svcForm, ratePer1k: e.target.value })}
                  className="px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <input
                  type="number"
                  required
                  placeholder="Min"
                  value={svcForm.min}
                  onChange={(e) => setSvcForm({ ...svcForm, min: e.target.value })}
                  className="px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <input
                  type="number"
                  required
                  placeholder="Max"
                  value={svcForm.max}
                  onChange={(e) => setSvcForm({ ...svcForm, max: e.target.value })}
                  className="px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Speed"
                  value={svcForm.speed}
                  onChange={(e) => setSvcForm({ ...svcForm, speed: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Refill"
                  value={svcForm.refill}
                  onChange={(e) => setSvcForm({ ...svcForm, refill: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
                <select
                  value={svcForm.status}
                  onChange={(e) =>
                    setSvcForm({
                      ...svcForm,
                      status: e.target.value as "Active" | "Inactive",
                    })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Description"
                value={svcForm.description}
                onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Save Service
              </button>
            </form>
          </div>
        )}

        {showBulkImport && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleBulkImportServices}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">Bulk Import Services</h3>
                <button type="button" onClick={() => setShowBulkImport(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Format: Platform | Category | Name | RatePer1k | Min | Max | Speed
              </p>
              <textarea
                rows={6}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Instagram | Followers | Nepal Targeted Followers | 3.20 | 100 | 50000 | 10K / day\nTikTok | Views | Instant FYP Views | 0.12 | 500 | 1000000 | 500K / day`}
                className="w-full p-3 text-xs font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Import Services Now
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- Render Section 4: Orders Management ---
  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              "All",
              "Pending",
              "Processing",
              "In Progress",
              "Completed",
              "Partial",
              "Cancelled",
            ] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setOrderStatusFilter(st)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                orderStatusFilter === st
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder="Search order, user, link..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
          />
        </div>
      </div>

      {selectedOrderIds.length > 0 && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-blue-900 dark:text-blue-200">
            {selectedOrderIds.length} orders selected
          </span>
          <div className="flex items-center gap-2">
            <select
              value={bulkOrderStatus}
              onChange={(e) => setBulkOrderStatus(e.target.value as OrderStatus)}
              className="px-2.5 py-1.5 border border-blue-300 bg-white dark:bg-slate-900 rounded"
            >
              <option value="Processing">Processing</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Partial">Partial</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <button
              type="button"
              onClick={handleBulkOrderApply}
              className="px-3 py-1.5 bg-blue-600 text-white font-semibold rounded cursor-pointer"
            >
              Apply Bulk Action
            </button>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs font-medium text-slate-500">
                <th className="py-3 px-3">
                  <input
                    type="checkbox"
                    checked={
                      filteredOrders.length > 0 &&
                      selectedOrderIds.length === filteredOrders.length
                    }
                    onChange={(e) =>
                      setSelectedOrderIds(
                        e.target.checked ? filteredOrders.map((o) => o.id) : []
                      )
                    }
                  />
                </th>
                <th className="py-3 px-4">Order · User</th>
                <th className="py-3 px-4">Service & Link</th>
                <th className="py-3 px-4 text-right">Qty / Rem</th>
                <th className="py-3 px-4 text-right">Charge</th>
                <th className="py-3 px-4">Status Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredOrders.map((ord) => (
                <tr key={ord.id}>
                  <td className="py-3 px-3">
                    <input
                      type="checkbox"
                      checked={selectedOrderIds.includes(ord.id)}
                      onChange={(e) =>
                        setSelectedOrderIds((prev) =>
                          e.target.checked
                            ? [...prev, ord.id]
                            : prev.filter((id) => id !== ord.id)
                        )
                      }
                    />
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    <div>#{ord.id.slice(0, 8)}</div>
                    <div className="text-slate-500">
                      {ord.userId.slice(0, 10)} · {formatTimestamp(ord.createdAt)}
                    </div>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="font-medium truncate">{ord.serviceName}</div>
                    <div className="text-xs text-slate-500 truncate">{ord.link}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                    {ord.quantity.toLocaleString()} / {ord.remains.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                    {formatMoney(ord.charge, currency)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <select
                        value={ord.status}
                        onChange={(e) =>
                          handleUpdateOrderStatus(ord, e.target.value as OrderStatus)
                        }
                        className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Processing">Processing</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Partial">Partial</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                      {ord.refillRequested && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!cloudSyncEnabled && onMutateLocal) {
                              await onMutateLocal((prev) => ({
                                ...prev,
                                orders: prev.orders.map((o) =>
                                  o.id === ord.id ? { ...o, refillRequested: false } : o
                                ),
                              }));
                            } else {
                              await updateDoc(doc(db, "orders", ord.id), {
                                refillRequested: false,
                                updatedAt: serverTimestamp(),
                              });
                            }
                            await onLogAction("DISPATCH_REFILL", ord.id, "Refill completed");
                            onNotice(`Refill dispatched for #${ord.id.slice(0, 8)}.`);
                          }}
                          className="text-xs text-blue-600 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Approve Refill
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
