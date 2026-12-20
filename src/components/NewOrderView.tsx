import React, { useMemo, useState } from "react";
import {
  collection,
  doc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import {
  CheckCircle2,
  Clock,
  Info,
  Layers,
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Zap,
} from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { ALL_PLATFORMS } from "../data/smmServices";
import {
  BLUEPRINT_LIMITS,
  CouponCode,
  CurrencyCode,
  SmmService,
  UserAccount,
} from "../types";
import { formatMoney, formatRatePer1k } from "../utils/currency";

interface NewOrderViewProps {
  services: SmmService[];
  userAccount: UserAccount | null;
  currency: CurrencyCode;
  initialServiceId?: string;
  onOrderSuccess: (message: string) => void;
  onRequireAuth: () => void;
  onNavigateToWallet: () => void;
}

export const NewOrderView: React.FC<NewOrderViewProps> = ({
  services,
  userAccount,
  currency,
  initialServiceId,
  onOrderSuccess,
  onRequireAuth,
  onNavigateToWallet,
}) => {
  const activeServices = useMemo(
    () => services.filter((s) => s.status !== "Inactive"),
    [services]
  );

  const initialService = useMemo(
    () =>
      activeServices.find((s) => s.id === initialServiceId) ||
      activeServices[0],
    [activeServices, initialServiceId]
  );

  const [orderTab, setOrderTab] = useState<"single" | "mass">("single");
  const [selectedPlatform, setSelectedPlatform] = useState<string>(
    initialService?.platform || "Instagram"
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialService?.id || ""
  );
  const [link, setLink] = useState("");
  const [quantity, setQuantity] = useState<number>(initialService?.min || 100);
  const [dripFeed, setDripFeed] = useState(false);
  const [dripRuns, setDripRuns] = useState(2);
  const [dripInterval, setDripInterval] = useState(60);

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponCode | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);

  const [serviceQuery, setServiceQuery] = useState("");
  const [sortCheapest, setSortCheapest] = useState(true);
  const [massInput, setMassInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const platformServices = useMemo(() => {
    const q = serviceQuery.trim().toLowerCase();
    const byPlatform = activeServices.filter(
      (s) => s.platform === selectedPlatform
    );
    const base = byPlatform.length > 0 ? byPlatform : activeServices;
    const filtered = q
      ? base.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q) ||
            s.id.toLowerCase().includes(q)
        )
      : base;
    const finalList = filtered.length > 0 ? filtered : base;
    return sortCheapest
      ? [...finalList].sort((a, b) => a.ratePer1k - b.ratePer1k)
      : finalList;
  }, [activeServices, selectedPlatform, serviceQuery, sortCheapest]);

  const currentService = useMemo(() => {
    return (
      platformServices.find((s) => s.id === selectedServiceId) ||
      platformServices[0] ||
      activeServices[0]
    );
  }, [platformServices, selectedServiceId, activeServices]);

  const handlePlatformChange = (platform: string) => {
    setSelectedPlatform(platform);
    setServiceQuery("");
    const byPlatform = activeServices.filter((s) => s.platform === platform);
    const list = sortCheapest
      ? [...byPlatform].sort((a, b) => a.ratePer1k - b.ratePer1k)
      : byPlatform;
    const first = list[0];
    if (first) {
      setSelectedServiceId(first.id);
      setQuantity(first.min);
      setDripFeed(false);
    }
    setErrorMsg(null);
  };

  const handleServiceChange = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    const svc = activeServices.find((s) => s.id === serviceId);
    if (svc) {
      setQuantity(svc.min);
      if (!svc.dripFeed) setDripFeed(false);
    }
    setErrorMsg(null);
  };

  const effectiveTotalQty = useMemo(() => {
    const base = Number(quantity) || 0;
    return dripFeed ? base * Math.max(1, Number(dripRuns) || 1) : base;
  }, [quantity, dripFeed, dripRuns]);

  const rawCharge = useMemo(() => {
    if (!currentService) return 0;
    return Number(((effectiveTotalQty / 1000) * currentService.ratePer1k).toFixed(4));
  }, [currentService, effectiveTotalQty]);

  const estimatedCharge = useMemo(() => {
    if (!appliedCoupon) return rawCharge;
    const discounted = rawCharge * (1 - appliedCoupon.discountPercent / 100);
    return Number(Math.max(0.0001, discounted).toFixed(4));
  }, [rawCharge, appliedCoupon]);

  const handleApplyCoupon = async () => {
    setCouponMessage(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    if (!userAccount) {
      onRequireAuth();
      return;
    }
    try {
      const q = query(
        collection(db, "coupons"),
        where("code", "==", code),
        where("active", "==", true)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        setAppliedCoupon(null);
        setCouponMessage("Invalid or inactive coupon code.");
        return;
      }
      const docSnap = snap.docs[0];
      const data = docSnap.data() as Omit<CouponCode, "id">;
      if (data.usedCount >= data.maxUses) {
        setAppliedCoupon(null);
        setCouponMessage("This coupon has reached its redemption limit.");
        return;
      }
      setAppliedCoupon({ id: docSnap.id, ...data });
      setCouponMessage(`${data.discountPercent}% discount applied.`);
    } catch (err) {
      setCouponMessage("Could not verify coupon.");
      console.error(err);
    }
  };

  const parsedMassLines = useMemo(() => {
    if (!massInput.trim()) return [];
    return massInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const parts = line.split("|").map((p) => p.trim());
        const svcId = parts[0] || "";
        const targetLink = parts[1] || "";
        const qty = parseInt(parts[2] || "0", 10);
        const svc = activeServices.find((s) => s.id === svcId);
        let valid = true;
        let reason = "";
        if (!svc) {
          valid = false;
          reason = `Unknown service ID "${svcId}"`;
        } else if (
          targetLink.length < BLUEPRINT_LIMITS.LINK_MIN ||
          targetLink.length > BLUEPRINT_LIMITS.LINK_MAX
        ) {
          valid = false;
          reason = "Invalid target link";
        } else if (Number.isNaN(qty) || qty < svc.min || qty > svc.max) {
          valid = false;
          reason = `Qty must be ${svc.min}–${svc.max}`;
        }
        const cost = svc ? Number(((qty / 1000) * svc.ratePer1k).toFixed(4)) : 0;
        return {
          index: index + 1,
          svcId,
          svc,
          targetLink,
          qty,
          cost,
          valid,
          reason,
        };
      });
  }, [massInput, activeServices]);

  const massTotalCharge = useMemo(() => {
    return Number(
      parsedMassLines
        .filter((l) => l.valid)
        .reduce((acc, item) => acc + item.cost, 0)
        .toFixed(4)
    );
  }, [parsedMassLines]);

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!userAccount) {
      onRequireAuth();
      return;
    }
    if (userAccount.status === "Blocked") {
      setErrorMsg("Your account is currently suspended. Contact support.");
      return;
    }
    if (!currentService) {
      setErrorMsg("Please select an active service.");
      return;
    }
    const trimmedLink = link.trim();
    if (
      trimmedLink.length < BLUEPRINT_LIMITS.LINK_MIN ||
      trimmedLink.length > BLUEPRINT_LIMITS.LINK_MAX
    ) {
      setErrorMsg("Enter a valid target URL or username (5–500 characters).");
      return;
    }
    if (
      !Number.isInteger(effectiveTotalQty) ||
      effectiveTotalQty < currentService.min ||
      effectiveTotalQty > currentService.max
    ) {
      setErrorMsg(
        `Quantity must be between ${currentService.min.toLocaleString()} and ${currentService.max.toLocaleString()}.`
      );
      return;
    }
    if (userAccount.balance < estimatedCharge) {
      setErrorMsg(
        `Insufficient balance (${formatMoney(userAccount.balance, currency)}). Add funds to place this order.`
      );
      return;
    }

    setSubmitting(true);
    const orderRef = doc(collection(db, "orders"));
    const txRef = doc(collection(db, "transactions"));
    const userRef = doc(db, "users", userAccount.uid);

    try {
      await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error("User profile not initialized.");
        }
        const currentBal = Number(userSnap.data().balance ?? 0);
        if (currentBal < estimatedCharge) {
          throw new Error("Insufficient wallet balance.");
        }
        tx.update(userRef, {
          balance: Number((currentBal - estimatedCharge).toFixed(4)),
          totalSpent: Number(
            (Number(userSnap.data().totalSpent ?? 0) + estimatedCharge).toFixed(4)
          ),
          totalOrders: increment(1),
          updatedAt: serverTimestamp(),
        });
        tx.set(orderRef, {
          userId: userAccount.uid,
          serviceId: currentService.id,
          serviceName: currentService.name.slice(0, BLUEPRINT_LIMITS.SERVICE_NAME_MAX),
          platform: currentService.platform.slice(0, BLUEPRINT_LIMITS.PLATFORM_MAX),
          link: trimmedLink,
          quantity: effectiveTotalQty,
          charge: estimatedCharge,
          startCount: Math.floor(120 + Math.random() * 4800),
          remains: effectiveTotalQty,
          dripFeed: Boolean(dripFeed && currentService.dripFeed),
          dripRuns: dripFeed ? Math.max(1, Math.min(100, dripRuns)) : 1,
          dripInterval: dripFeed ? Math.max(1, Math.min(10080, dripInterval)) : 60,
          providerId: currentService.providerId || "",
          refillRequested: false,
          status: "Pending",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: userAccount.uid,
          type: "order",
          amount: Math.max(0.0001, estimatedCharge),
          description: `Order #${orderRef.id.slice(0, 8)} · ${currentService.name}`.slice(
            0,
            BLUEPRINT_LIMITS.TX_DESC_MAX
          ),
          referenceId: orderRef.id,
          createdAt: serverTimestamp(),
        });
        if (appliedCoupon) {
          tx.update(doc(db, "coupons", appliedCoupon.id), {
            usedCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        }
      });

      setLink("");
      setAppliedCoupon(null);
      setCouponInput("");
      setCouponMessage(null);
      onOrderSuccess(`Order #${orderRef.id.slice(0, 8)} queued for delivery.`);
    } catch (err) {
      if (err instanceof Error && err.message.includes("Insufficient")) {
        setErrorMsg(err.message);
      } else {
        handleFirestoreError(err, OperationType.WRITE, "orders");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!userAccount) {
      onRequireAuth();
      return;
    }
    if (userAccount.status === "Blocked") {
      setErrorMsg("Your account is currently suspended. Contact support.");
      return;
    }
    const validLines = parsedMassLines.filter((l) => l.valid && l.svc);
    if (validLines.length === 0 || validLines.length !== parsedMassLines.length) {
      setErrorMsg("Fix invalid lines in your mass order list before submitting.");
      return;
    }
    if (validLines.length > 25) {
      setErrorMsg("Submit up to 25 lines per mass order batch.");
      return;
    }
    if (userAccount.balance < massTotalCharge) {
      setErrorMsg("Insufficient wallet balance for this mass order batch.");
      return;
    }

    setSubmitting(true);
    const userRef = doc(db, "users", userAccount.uid);

    try {
      await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error("User profile not found.");
        const currentBal = Number(userSnap.data().balance ?? 0);
        if (currentBal < massTotalCharge) {
          throw new Error("Insufficient wallet balance.");
        }
        tx.update(userRef, {
          balance: Number((currentBal - massTotalCharge).toFixed(4)),
          totalSpent: Number(
            (Number(userSnap.data().totalSpent ?? 0) + massTotalCharge).toFixed(4)
          ),
          totalOrders: increment(validLines.length),
          updatedAt: serverTimestamp(),
        });

        for (const item of validLines) {
          const svc = item.svc!;
          const oRef = doc(collection(db, "orders"));
          const tRef = doc(collection(db, "transactions"));
          tx.set(oRef, {
            userId: userAccount.uid,
            serviceId: svc.id,
            serviceName: svc.name.slice(0, BLUEPRINT_LIMITS.SERVICE_NAME_MAX),
            platform: svc.platform.slice(0, BLUEPRINT_LIMITS.PLATFORM_MAX),
            link: item.targetLink,
            quantity: item.qty,
            charge: item.cost,
            startCount: Math.floor(100 + Math.random() * 2000),
            remains: item.qty,
            dripFeed: false,
            dripRuns: 1,
            dripInterval: 60,
            providerId: svc.providerId || "",
            refillRequested: false,
            status: "Pending",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          tx.set(tRef, {
            userId: userAccount.uid,
            type: "order",
            amount: Math.max(0.0001, item.cost),
            description: `Mass Order #${oRef.id.slice(0, 8)} · ${svc.name}`.slice(
              0,
              BLUEPRINT_LIMITS.TX_DESC_MAX
            ),
            referenceId: oRef.id,
            createdAt: serverTimestamp(),
          });
        }
      });

      setMassInput("");
      onOrderSuccess(`${validLines.length} bulk orders queued for delivery.`);
    } catch (err) {
      if (err instanceof Error && err.message.includes("Insufficient")) {
        setErrorMsg(err.message);
      } else {
        handleFirestoreError(err, OperationType.WRITE, "orders");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Available Wallet</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {userAccount ? formatMoney(userAccount.balance, currency) : formatMoney(0, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {userAccount ? (
              <button
                type="button"
                onClick={onNavigateToWallet}
                className="text-indigo-600 hover:underline font-medium cursor-pointer"
              >
                Add funds via eSewa, Khalti or Card
              </button>
            ) : (
              "Sign in to sync wallet"
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Active Services</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {activeServices.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Across 12 social networks</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Orders Placed</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {userAccount ? userAccount.totalOrders.toLocaleString() : "0"}
          </div>
          <div className="mt-1 text-xs text-slate-500">Real-time tracking enabled</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Lifetime Spend</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {userAccount ? formatMoney(userAccount.totalSpent, currency) : formatMoney(0, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Automated refill coverage</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Launch Boost Campaign
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select platform, service tier, and quantity for instant queue dispatch
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setOrderTab("single")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  orderTab === "single"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Single Order
              </button>
              <button
                type="button"
                onClick={() => setOrderTab("mass")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  orderTab === "mass"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Mass Order
              </button>
            </div>
          </div>

          {orderTab === "single" ? (
            <form onSubmit={handleSingleSubmit} className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Platform Network
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {ALL_PLATFORMS.map((platform) => {
                    const active = selectedPlatform === platform;
                    return (
                      <button
                        key={platform}
                        type="button"
                        onClick={() => handlePlatformChange(platform)}
                        className={`px-3 py-2 text-xs font-medium rounded-lg border text-center transition-colors whitespace-nowrap truncate cursor-pointer ${
                          active
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                        }`}
                      >
                        {platform}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="service-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Boosting Service ({platformServices.length} available in {selectedPlatform})
                  </label>
                  <button
                    type="button"
                    onClick={() => setSortCheapest((v) => !v)}
                    className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
                  >
                    {sortCheapest ? "Sorted: Cheapest First" : "Sorted: Default ID"}
                  </button>
                </div>

                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={serviceQuery}
                    onChange={(e) => setServiceQuery(e.target.value)}
                    placeholder={`Search ${selectedPlatform} services (e.g. views, likes, followers, nepal)...`}
                    className="w-full pl-8 pr-3.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>

                <select
                  id="service-select"
                  value={currentService?.id || ""}
                  onChange={(e) => handleServiceChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                >
                  {platformServices.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      ID {svc.id} · {svc.name} — {formatRatePer1k(svc.ratePer1k, currency)} / 1K
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="target-link"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Target Link or Handle
                  </label>
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="target-link"
                      type="text"
                      required
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder="https://instagram.com/p/... or @username"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="order-qty"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Quantity ({currentService?.min.toLocaleString()} –{" "}
                    {currentService?.max.toLocaleString()})
                  </label>
                  <input
                    id="order-qty"
                    type="number"
                    min={currentService?.min || 10}
                    max={currentService?.max || 10000000}
                    step={1}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value || "0", 10))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              {/* Coupon Code Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 pt-1">
                <div className="flex-1">
                  <label
                    htmlFor="coupon-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Promo Coupon Code (Optional)
                  </label>
                  <div className="relative">
                    <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="coupon-input"
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Enter promo code e.g. BOOST20"
                      className="w-full pl-9 pr-3.5 py-2 text-sm font-mono uppercase bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Apply Coupon
                </button>
              </div>
              {couponMessage && (
                <p
                  className={`text-xs ${
                    appliedCoupon ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {couponMessage}
                </p>
              )}

              {currentService?.dripFeed && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={dripFeed}
                      onChange={(e) => setDripFeed(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                    />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Enable Drip-Feed Scheduling
                    </span>
                    <span className="text-xs text-slate-500">
                      Split delivery across multiple timed intervals
                    </span>
                  </label>

                  {dripFeed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Number of Runs (1–100)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={dripRuns}
                          onChange={(e) => setDripRuns(parseInt(e.target.value || "1", 10))}
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Interval (Minutes)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10080}
                          value={dripInterval}
                          onChange={(e) =>
                            setDripInterval(parseInt(e.target.value || "60", 10))
                          }
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500">Total Charge</div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                      {formatMoney(estimatedCharge, currency, 4)}
                    </span>
                    {appliedCoupon && (
                      <span className="text-xs text-slate-400 line-through font-mono">
                        {formatMoney(rawCharge, currency, 4)}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? "Submitting Order..." : "Submit Boost Order"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMassSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  One Order Per Line — Format: service_id | link | quantity
                </label>
                <textarea
                  rows={7}
                  value={massInput}
                  onChange={(e) => setMassInput(e.target.value)}
                  placeholder={`101 | https://instagram.com/brandname | 1000\n202 | https://tiktok.com/@creator/video/123 | 5000`}
                  className="w-full p-3.5 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              {parsedMassLines.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {parsedMassLines.map((line) => (
                    <div
                      key={line.index}
                      className="flex items-center justify-between gap-4 px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-slate-500">#{line.index}</span>
                      <span className="truncate flex-1 text-slate-700 dark:text-slate-300">
                        {line.valid ? line.svc?.name : line.reason}
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          line.valid ? "text-slate-900 dark:text-slate-100" : "text-red-600"
                        }`}
                      >
                        {line.valid ? formatMoney(line.cost, currency, 4) : "Invalid"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500">Batch Charge</div>
                  <div className="text-xl font-bold font-mono tabular-nums">
                    {formatMoney(massTotalCharge, currency, 4)}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting || parsedMassLines.length === 0}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {submitting ? "Dispatching..." : "Dispatch Mass Orders"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Service Details Panel */}
        <aside className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <div className="text-xs text-slate-500">
              Service ID {currentService?.id} · {currentService?.platform} ·{" "}
              {currentService?.category}
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
              {currentService?.name}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {currentService?.description}
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800 text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-2">
                <Zap className="w-4 h-4 text-slate-400" /> Rate per 1,000
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {currentService ? formatRatePer1k(currentService.ratePer1k, currency) : "-"}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" /> Average Start
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {currentService?.avgTime}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-400" /> Delivery Speed
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {currentService?.speed}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-slate-400" /> Refill Policy
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {currentService?.refill}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-400" /> Min / Max
              </span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {currentService?.min.toLocaleString()} /{" "}
                {currentService?.max.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-slate-500 leading-relaxed">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Ensure the target profile or post is set to public before submitting
              so delivery starts immediately.
            </span>
          </div>

          <div className="pt-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Lifetime Non-Drop Guarantee — stays permanently once ordered</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
