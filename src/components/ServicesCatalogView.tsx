import React, { useEffect, useMemo, useState } from "react";
import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { Plus, Search, X } from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { ALL_PLATFORMS } from "../data/smmServices";
import {
  BLUEPRINT_LIMITS,
  CurrencyCode,
  SmmService,
  UserAccount,
} from "../types";
import { formatRatePer1k } from "../utils/currency";

interface ServicesCatalogViewProps {
  services: SmmService[];
  userAccount: UserAccount | null;
  currency: CurrencyCode;
  initialPlatform?: string;
  onSelectService: (serviceId: string) => void;
  onRequireAuth: () => void;
  onServiceAdded: (message: string) => void;
}

export const ServicesCatalogView: React.FC<ServicesCatalogViewProps> = ({
  services,
  userAccount,
  currency,
  initialPlatform,
  onSelectService,
  onRequireAuth,
  onServiceAdded,
}) => {
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<string>(
    initialPlatform || "All"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [sortOrder, setSortOrder] = useState<"default" | "cheapest" | "highest">(
    "cheapest"
  );
  const [page, setPage] = useState(1);
  const [showAddModal, setShowAddModal] = useState(false);

  const pageSize = 50;

  useEffect(() => {
    if (initialPlatform) {
      setPlatformFilter(initialPlatform);
      setPage(1);
    }
  }, [initialPlatform]);

  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<string>("Instagram");
  const [category, setCategory] = useState("Followers");
  const [ratePer1k, setRatePer1k] = useState("45");
  const [min, setMin] = useState("50");
  const [max, setMax] = useState("100000");
  const [avgTime, setAvgTime] = useState("10 mins");
  const [speed, setSpeed] = useState("20K / day");
  const [refill, setRefill] = useState("Lifetime Non-Drop");
  const [dripFeed, setDripFeed] = useState(true);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => {
      if (platformFilter === "All" || s.platform === platformFilter) {
        set.add(s.category);
      }
    });
    return Array.from(set).sort();
  }, [services, platformFilter]);

  const visibleServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = services.filter((svc) => {
      if (svc.status === "Inactive" && userAccount?.role !== "admin") {
        return false;
      }
      if (platformFilter !== "All" && svc.platform !== platformFilter) {
        return false;
      }
      if (categoryFilter !== "All" && svc.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        svc.id.toLowerCase().includes(q) ||
        svc.name.toLowerCase().includes(q) ||
        svc.platform.toLowerCase().includes(q) ||
        svc.category.toLowerCase().includes(q)
      );
    });
    if (sortOrder === "cheapest") {
      return [...filtered].sort((a, b) => a.ratePer1k - b.ratePer1k);
    }
    if (sortOrder === "highest") {
      return [...filtered].sort((a, b) => b.ratePer1k - a.ratePer1k);
    }
    return filtered;
  }, [services, search, platformFilter, categoryFilter, sortOrder, userAccount?.role]);

  const totalPages = Math.max(1, Math.ceil(visibleServices.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedServices = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return visibleServices.slice(start, start + pageSize);
  }, [visibleServices, safePage]);

  const handleOpenAdd = () => {
    if (!userAccount) {
      onRequireAuth();
      return;
    }
    setFormError(null);
    setShowAddModal(true);
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!userAccount) {
      onRequireAuth();
      return;
    }

    const cleanName = name.trim();
    const cleanCategory = category.trim();
    const cleanAvgTime = avgTime.trim();
    const cleanSpeed = speed.trim();
    const cleanRefill = refill.trim();
    const cleanDesc = description.trim();
    const parsedRate = parseFloat(ratePer1k);
    const parsedMin = parseInt(min, 10);
    const parsedMax = parseInt(max, 10);

    if (
      cleanName.length < BLUEPRINT_LIMITS.SERVICE_NAME_MIN ||
      cleanName.length > BLUEPRINT_LIMITS.SERVICE_NAME_MAX
    ) {
      setFormError("Service name must be 2–160 characters.");
      return;
    }
    if (Number.isNaN(parsedRate) || parsedRate < 0.01 || parsedRate > 1000000) {
      setFormError("Rate per 1K must be between रू 0.01 and रू 10,00,000.");
      return;
    }
    if (
      Number.isNaN(parsedMin) ||
      Number.isNaN(parsedMax) ||
      parsedMin < 1 ||
      parsedMax < parsedMin
    ) {
      setFormError("Max quantity must be greater than or equal to Min quantity.");
      return;
    }

    setSaving(true);
    const serviceRef = doc(collection(db, "services"));
    try {
      await setDoc(serviceRef, {
        name: cleanName,
        platform: platform.slice(0, BLUEPRINT_LIMITS.PLATFORM_MAX),
        category: cleanCategory.slice(0, BLUEPRINT_LIMITS.CATEGORY_MAX),
        ratePer1k: Number(parsedRate.toFixed(4)),
        min: parsedMin,
        max: parsedMax,
        avgTime: cleanAvgTime.slice(0, BLUEPRINT_LIMITS.AVG_TIME_MAX),
        speed: cleanSpeed.slice(0, BLUEPRINT_LIMITS.SPEED_MAX),
        refill: cleanRefill.slice(0, BLUEPRINT_LIMITS.REFILL_MAX),
        dripFeed,
        status: "Active",
        providerId: "",
        description: cleanDesc.slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        createdBy: userAccount.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowAddModal(false);
      setName("");
      setDescription("");
      onServiceAdded(`Service "${cleanName}" added to the catalog.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `services/${serviceRef.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ID, service name, platform, or category..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={platformFilter}
            onChange={(e) => {
              setPlatformFilter(e.target.value);
              setCategoryFilter("All");
              setPage(1);
            }}
            className="px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="All">All Platforms ({services.length})</option>
            {ALL_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="All">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as "default" | "cheapest" | "highest");
              setPage(1);
            }}
            className="px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="cheapest">Cheapest Rate First</option>
            <option value="default">Default ID Order</option>
            <option value="highest">Highest Rate First</option>
          </select>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Service
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Showing{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {visibleServices.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, visibleServices.length)}
            </strong>{" "}
            of{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {visibleServices.length.toLocaleString()}
            </strong>{" "}
            Lifetime Non-Drop services
          </span>
          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
            All services carry Lifetime Non-Drop protection
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Platform · Category</th>
                <th className="py-3 px-4 text-right">Rate / 1K</th>
                <th className="py-3 px-4 text-right">Min / Max</th>
                <th className="py-3 px-4">Speed · Guarantee</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {pagedServices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No services matched your filter criteria.
                  </td>
                </tr>
              ) : (
                pagedServices.map((svc) => (
                  <tr
                    key={svc.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">
                      {svc.isCustom ? svc.id.slice(0, 6) : svc.id}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {svc.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {svc.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {svc.platform} · {svc.category}
                      {svc.isCustom ? " · Custom" : ""}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatRatePer1k(svc.ratePer1k, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {svc.min.toLocaleString()} / {svc.max.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <span>{svc.speed}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {" "}
                        · {svc.refill}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectService(svc.id)}
                        className="px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-md transition-colors cursor-pointer"
                      >
                        Order Now
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs">
            <span className="text-slate-500">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Add Custom SMM Service
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateService} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Service Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Instagram Targeted USA Followers"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Platform
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  >
                    {ALL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Rate / 1K (NPR)
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={ratePer1k}
                    onChange={(e) => setRatePer1k(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Min Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={min}
                    onChange={(e) => setMin(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Max Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={max}
                    onChange={(e) => setMax(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Avg Start
                  </label>
                  <input
                    type="text"
                    required
                    value={avgTime}
                    onChange={(e) => setAvgTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Speed
                  </label>
                  <input
                    type="text"
                    required
                    value={speed}
                    onChange={(e) => setSpeed(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Refill
                  </label>
                  <input
                    type="text"
                    required
                    value={refill}
                    onChange={(e) => setRefill(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Retention profile, quality tier, and delivery notes..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dripFeed}
                  onChange={(e) => setDripFeed(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Supports Drip-Feed scheduling
              </label>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Service"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
