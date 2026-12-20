import React, { useMemo, useState } from "react";
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { RefreshCw, RotateCcw, Search, XCircle } from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  BLUEPRINT_LIMITS,
  BoostOrder,
  CurrencyCode,
  OrderStatus,
  UserAccount,
} from "../types";
import { formatMoney, formatTimestamp } from "../utils/currency";

interface OrdersViewProps {
  orders: BoostOrder[];
  userAccount: UserAccount | null;
  currency: CurrencyCode;
  onOrderNotice: (msg: string) => void;
  onRequireAuth: () => void;
}

const STATUS_TABS: Array<"All" | OrderStatus> = [
  "All",
  "Pending",
  "Processing",
  "In Progress",
  "Completed",
  "Cancelled",
];

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  userAccount,
  currency,
  onOrderNotice,
  onRequireAuth,
}) => {
  const [statusFilter, setStatusFilter] = useState<"All" | OrderStatus>("All");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((ord) => {
      if (statusFilter !== "All" && ord.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ord.id.toLowerCase().includes(q) ||
        ord.link.toLowerCase().includes(q) ||
        ord.serviceName.toLowerCase().includes(q) ||
        ord.platform.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const handleSyncProgress = async (order: BoostOrder) => {
    if (!userAccount) return;
    setBusyId(order.id);
    const nextStatus: OrderStatus =
      order.status === "Pending"
        ? "In Progress"
        : order.status === "Processing"
        ? "In Progress"
        : "Completed";
    const nextRemains =
      nextStatus === "Completed" ? 0 : Math.floor(order.quantity * 0.45);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        status: nextStatus,
        remains: nextRemains,
        updatedAt: serverTimestamp(),
      });
      onOrderNotice(
        `Order #${order.id.slice(0, 8)} synced to ${nextStatus}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestRefill = async (order: BoostOrder) => {
    if (!userAccount) return;
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        refillRequested: true,
        updatedAt: serverTimestamp(),
      });
      onOrderNotice(`Refill requested for order #${order.id.slice(0, 8)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrder = async (order: BoostOrder) => {
    if (!userAccount || order.status !== "Pending") return;
    setBusyId(order.id);
    const orderRef = doc(db, "orders", order.id);
    const userRef = doc(db, "users", userAccount.uid);
    const txRef = doc(collection(db, "transactions"));

    try {
      await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) return;
        const currentBal = Number(userSnap.data().balance ?? 0);
        tx.update(orderRef, {
          status: "Cancelled",
          remains: order.quantity,
          updatedAt: serverTimestamp(),
        });
        tx.update(userRef, {
          balance: Number((currentBal + order.charge).toFixed(4)),
          updatedAt: serverTimestamp(),
        });
        if (order.charge > 0) {
          tx.set(txRef, {
            userId: userAccount.uid,
            type: "refund",
            amount: order.charge,
            description: `Refund for cancelled order #${order.id.slice(0, 8)}`.slice(
              0,
              BLUEPRINT_LIMITS.TX_DESC_MAX
            ),
            referenceId: order.id,
            createdAt: serverTimestamp(),
          });
        }
      });
      onOrderNotice(
        `Order #${order.id.slice(0, 8)} cancelled and ${formatMoney(
          order.charge,
          currency
        )} refunded.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  if (!userAccount) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Sign in to Track Your Orders
        </h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Connect your Google account to view live campaign delivery counts,
          request refills, or cancel pending orders.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          Login / Register
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID or link..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Service & Target Link</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4 text-right">Remains</th>
                <th className="py-3 px-4 text-right">Charge</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No orders found in this view.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const statusClass =
                    ord.status === "Completed"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : ord.status === "Cancelled"
                      ? "text-red-600 dark:text-red-400"
                      : "text-amber-700 dark:text-amber-400";

                  return (
                    <tr
                      key={ord.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <div>#{ord.id.slice(0, 8)}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatTimestamp(ord.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {ord.serviceName}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {ord.platform} · {ord.link}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {ord.quantity.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {ord.remains.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium tabular-nums">
                        {formatMoney(ord.charge, currency, 4)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                        <span className={statusClass}>{ord.status}</span>
                        {ord.refillRequested && (
                          <span className="ml-1 text-indigo-600">· Refill Queued</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {ord.status !== "Completed" &&
                            ord.status !== "Cancelled" && (
                              <button
                                type="button"
                                disabled={busyId === ord.id}
                                onClick={() => handleSyncProgress(ord)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Sync
                              </button>
                            )}
                          {ord.status === "Pending" && (
                            <button
                              type="button"
                              disabled={busyId === ord.id}
                              onClick={() => handleCancelOrder(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                          )}
                          {ord.status === "Completed" && !ord.refillRequested && (
                            <button
                              type="button"
                              disabled={busyId === ord.id}
                              onClick={() => handleRequestRefill(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Refill
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
