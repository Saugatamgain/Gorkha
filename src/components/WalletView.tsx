import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import {
  Building2,
  Check,
  Clock,
  Copy,
  QrCode,
  Smartphone,
  Wallet,
} from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import {
  CurrencyCode,
  PaymentMethodsConfig,
  PaymentRequest,
  UserAccount,
  WalletTransaction,
} from "../types";
import { formatMoney, formatTimestamp } from "../utils/currency";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";

interface WalletViewProps {
  userAccount: UserAccount | null;
  transactions: WalletTransaction[];
  paymentRequests: PaymentRequest[];
  paymentConfig: PaymentMethodsConfig;
  currency: CurrencyCode;
  onWalletUpdated: (msg: string) => void;
  onRequireAuth: () => void;
}

type PaymentMethodKey = "eSewa" | "Khalti" | "IME Pay" | "Bank Transfer";

const PRESET_AMOUNTS = [100, 250, 500, 1000, 2500];
const MIN_DEPOSIT_NPR = 100;

export const WalletView: React.FC<WalletViewProps> = ({
  userAccount,
  transactions,
  paymentRequests,
  paymentConfig,
  currency,
  onWalletUpdated,
  onRequireAuth,
}) => {
  const enabledMethods = useMemo<PaymentMethodKey[]>(() => {
    const list: PaymentMethodKey[] = [];
    if (paymentConfig.esewaEnabled !== false) list.push("eSewa");
    if (paymentConfig.khaltiEnabled !== false) list.push("Khalti");
    if (paymentConfig.imePayEnabled !== false) list.push("IME Pay");
    if (paymentConfig.bankEnabled !== false) list.push("Bank Transfer");
    return list.length > 0
      ? list
      : ["eSewa", "Khalti", "IME Pay", "Bank Transfer"];
  }, [paymentConfig]);

  const [amount, setAmount] = useState("100");
  const [method, setMethod] = useState<PaymentMethodKey>(enabledMethods[0]);
  const [referenceCode, setReferenceCode] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [generatedQrMap, setGeneratedQrMap] = useState<Record<string, string>>(
    {}
  );

  useEffect(() => {
    if (!enabledMethods.includes(method)) {
      setMethod(enabledMethods[0]);
    }
  }, [enabledMethods, method]);

  const activeDetails = useMemo(() => {
    if (method === "eSewa") {
      return {
        label: "eSewa Wallet",
        name: paymentConfig.esewaName || "Januka Amgain",
        account: paymentConfig.esewaId || "9817182993",
        qrImageUrl:
          paymentConfig.esewaQrUrl || "/assets/aistudio/image_8b5bc289.png",
        instructions:
          paymentConfig.esewaInstructions ||
          "Scan the eSewa QR code or send money to 9817182993 (Januka Amgain), then enter your Transaction Code below.",
        qrPayload: JSON.stringify({
          eSewa_id: paymentConfig.esewaId || "9817182993",
          name: paymentConfig.esewaName || "Januka Amgain",
        }),
      };
    }
    if (method === "Khalti") {
      return {
        label: "Khalti Wallet",
        name: paymentConfig.khaltiName || "Januka Amgain",
        account: paymentConfig.khaltiId || "9817182993",
        qrImageUrl: paymentConfig.khaltiQrUrl || "",
        instructions:
          paymentConfig.khaltiInstructions ||
          "Scan the Khalti QR or send to 9817182993 (Januka Amgain), then enter your Khalti Reference ID below.",
        qrPayload: `Khalti Wallet | Number: ${
          paymentConfig.khaltiId || "9817182993"
        } | Name: ${paymentConfig.khaltiName || "Januka Amgain"}`,
      };
    }
    if (method === "IME Pay") {
      return {
        label: "IME Pay Wallet",
        name: paymentConfig.imePayName || "Januka Amgain",
        account: paymentConfig.imePayId || "9817182993",
        qrImageUrl: paymentConfig.imePayQrUrl || "",
        instructions:
          paymentConfig.imePayInstructions ||
          "Scan the IME Pay QR or send to 9817182993 (Januka Amgain), then enter your IME Pay Reference ID below.",
        qrPayload: `IME Pay | Number: ${
          paymentConfig.imePayId || "9817182993"
        } | Name: ${paymentConfig.imePayName || "Januka Amgain"}`,
      };
    }
    return {
      label: paymentConfig.bankName || "NIMB Bank",
      name: paymentConfig.bankHolderName || "Saugat Amgain",
      account: paymentConfig.bankAccountNumber || "21905440256667",
      qrImageUrl:
        paymentConfig.bankQrUrl || "/assets/aistudio/image_c3419b82.png",
      instructions:
        paymentConfig.bankDetails ||
        "NIMB Bank (Nepal Investment Mega Bank) · Account Name: Saugat Amgain · Account Number: 21905440256667",
      qrPayload:
        paymentConfig.bankDetails ||
        "NIMB Bank · Saugat Amgain · 21905440256667",
    };
  }, [method, paymentConfig]);

  // Generate a real scannable QR code when a custom QR image URL isn't supplied (e.g. Khalti & IME Pay)
  useEffect(() => {
    if (activeDetails.qrImageUrl) return;
    let cancelled = false;
    QRCode.toDataURL(activeDetails.qrPayload, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (!cancelled) {
          setGeneratedQrMap((prev) => ({
            ...prev,
            [activeDetails.qrPayload]: url,
          }));
        }
      })
      .catch(() => {
        // Fallback silently if QR generation fails
      });
    return () => {
      cancelled = true;
    };
  }, [activeDetails.qrImageUrl, activeDetails.qrPayload]);

  const displayedQrSrc =
    activeDetails.qrImageUrl || generatedQrMap[activeDetails.qrPayload] || "";

  const handleCopy = (label: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSubmitPaymentRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!userAccount) {
      onRequireAuth();
      return;
    }
    const parsed = parseFloat(amount);
    if (Number.isNaN(parsed) || parsed < MIN_DEPOSIT_NPR) {
      setErrorMsg(
        `Minimum deposit is रू ${MIN_DEPOSIT_NPR}. You can deposit रू ${MIN_DEPOSIT_NPR} or any higher amount.`
      );
      return;
    }
    if (parsed > 10_000_000) {
      setErrorMsg("Single deposit limit is रू 1,00,00,000.");
      return;
    }
    if (referenceCode.trim().length < 2) {
      setErrorMsg("Enter the payment transaction / reference ID.");
      return;
    }
    setSubmitting(true);
    const reqRef = doc(collection(db, "payment_requests"));
    try {
      await setDoc(reqRef, {
        userId: userAccount.uid,
        userEmail: userAccount.email,
        method,
        amount: Number(parsed.toFixed(2)),
        referenceCode: referenceCode.trim().slice(0, 120),
        note: note.trim().slice(0, 300),
        status: "Pending",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await fetch("/api/payment-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reqRef.id,
          userId: userAccount.uid,
          userDisplayName: userAccount.displayName,
          userEmail: userAccount.email,
          method,
          amount: Number(parsed.toFixed(2)),
          referenceCode: referenceCode.trim().slice(0, 120),
          note: note.trim().slice(0, 300),
        }),
      }).catch(() => undefined);
      setReferenceCode("");
      setNote("");
      onWalletUpdated(
        `${method} deposit request (${formatMoney(
          parsed,
          currency
        )}) submitted. Funds will be credited after Admin approval.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `payment_requests/${reqRef.id}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!userAccount) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Sign in to Add Funds (NPR)
        </h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Add wallet balance in Nepali Rupees (रू) starting from minimum रू 100
          via eSewa, Khalti, IME Pay, or NIMB Bank Transfer QR.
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
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Deposit Form with QR Code */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500">
                Current Balance (Nepali Rupee · NPR)
              </div>
              <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {formatMoney(userAccount.balance, currency)}
              </div>
            </div>
            <Wallet className="w-8 h-8 text-indigo-600" />
          </div>

          <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg text-xs text-amber-800 dark:text-amber-300">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              Minimum deposit: <strong>रू 100</strong> (no limit above रू 100).
              Balance is added after <strong>Admin Approval</strong>.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Quick Amount (NPR)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={`py-2 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                    Number(amount) === preset
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  रू {preset.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Deposit Amount (NPR · Minimum रू 100)
            </label>
            <input
              type="number"
              min={MIN_DEPOSIT_NPR}
              max={10000000}
              step="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter amount (min 100)"
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Choose Payment Method (Scan QR &amp; Submit Proof)
            </div>

            <form onSubmit={handleSubmitPaymentRequest} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {enabledMethods.map((gw) => (
                  <button
                    key={gw}
                    type="button"
                    onClick={() => setMethod(gw)}
                    className={`flex items-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      method === gw
                        ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {gw === "Bank Transfer" ? (
                      <Building2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Smartphone className="w-4 h-4 shrink-0" />
                    )}
                    {gw}
                  </button>
                ))}
              </div>

              {/* Payment QR Code & Account Details Card */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <QrCode className="w-4 h-4 text-indigo-600" />
                    <span>{activeDetails.label} QR Code</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    NPR Only
                  </span>
                </div>

                {displayedQrSrc && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col items-center gap-2">
                    <img
                      src={displayedQrSrc}
                      alt={`${method} Payment QR Code`}
                      referrerPolicy="no-referrer"
                      className="w-56 max-w-full h-auto rounded-lg object-contain border border-slate-100 dark:border-slate-800"
                    />
                    <div className="text-center space-y-0.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {activeDetails.name}
                      </div>
                      <div className="text-xs font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                        {activeDetails.account}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">
                        Account Name
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {activeDetails.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy("name", activeDetails.name)}
                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
                      title="Copy name"
                    >
                      {copiedKey === "name" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">
                        {method === "Bank Transfer"
                          ? "Account Number"
                          : `${method} Number / ID`}
                      </div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {activeDetails.account}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy("account", activeDetails.account)
                      }
                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
                      title="Copy number"
                    >
                      {copiedKey === "account" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
                  {activeDetails.instructions}
                </div>
              </div>

              <input
                type="text"
                required
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="Transaction / Reference Code (e.g. 0A7X9K2)"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Sender phone or remarks (optional)"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
              />

              {errorMsg && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {submitting
                  ? "Submitting for Admin Approval..."
                  : `Submit रू ${
                      Number(amount) >= MIN_DEPOSIT_NPR
                        ? Number(amount).toLocaleString()
                        : MIN_DEPOSIT_NPR
                    } Proof for Admin Approval`}
              </button>
            </form>
          </div>
        </div>

        {/* Ledger + Payment Requests */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Payment Approval Requests ({paymentRequests.length})
              </h3>
              <span className="text-xs text-slate-500">Admin Verified</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {paymentRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Submit a deposit proof using the QR code on the left. Once the
                  Admin approves it, your NPR balance will update automatically.
                </div>
              ) : (
                paymentRequests.map((req) => (
                  <div
                    key={req.id}
                    className="px-5 py-3 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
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
                        {req.status === "Pending"
                          ? "Pending Admin Approval"
                          : req.status}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Wallet Transaction Ledger
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {transactions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No transactions recorded yet.
                </div>
              ) : (
                transactions.map((tx) => {
                  const isCredit = tx.type === "deposit" || tx.type === "refund";
                  return (
                    <div
                      key={tx.id}
                      className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {tx.description}
                          </div>
                          <div className="text-xs text-slate-500">
                            {tx.type.toUpperCase()} ·{" "}
                            {formatTimestamp(tx.createdAt)}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isCredit
                            ? "text-emerald-600"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {isCredit ? "+" : "-"}
                        {formatMoney(tx.amount, currency)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
