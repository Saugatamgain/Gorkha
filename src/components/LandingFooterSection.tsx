import React, { useState } from "react";
import {
  Bell,
  CheckCircle2,
  Download,
  Mail,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { CurrencyCode, NavTab } from "../types";
import { formatMoney } from "../utils/currency";

interface LandingFooterSectionProps {
  balance: number;
  currency: CurrencyCode;
  onNavigateTab: (tab: Exclude<NavTab, "admin" | "login">) => void;
  onNavigateService: (platform: string) => void;
  onOpenLegal: (type: "terms" | "privacy") => void;
  onOpenAdmin?: () => void;
}

type FooterInfoModal =
  | "android"
  | "ios"
  | "about"
  | "blog"
  | "refund"
  | "faq"
  | null;

export const LandingFooterSection: React.FC<LandingFooterSectionProps> = ({
  balance,
  currency,
  onNavigateTab,
  onNavigateService,
  onOpenLegal,
  onOpenAdmin,
}) => {
  const [infoModal, setInfoModal] = useState<FooterInfoModal>(null);

  const scrollToTopAndGo = (tab: Exclude<NavTab, "admin" | "login">) => {
    onNavigateTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openPlatformServices = (platform: string) => {
    onNavigateService(platform);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      {/* Install Our Mobile App Showcase */}
      <section className="px-4 sm:px-8 pt-6 pb-10 max-w-[1400px] w-full mx-auto">
        <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white border border-indigo-800/60 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-300">
              <Smartphone className="w-4 h-4" />
              <span>Mobile Experience</span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              Install Our Mobile App
            </h2>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Manage your social media growth campaigns anytime and anywhere with our
              dedicated mobile application. Enjoy instant order tracking, quick fund
              additions, 24/7 support access, and real-time push notifications straight
              to your device for optimal convenience and performance.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setInfoModal("android")}
                className="inline-flex items-center gap-2.5 px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Download for Android
              </button>
              <button
                type="button"
                onClick={() => setInfoModal("ios")}
                className="inline-flex items-center gap-2.5 px-5 py-3 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Smartphone className="w-4 h-4" />
                Download for iOS
              </button>
            </div>
          </div>

          {/* Mobile App Preview Frame */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="w-full max-w-[300px] bg-slate-950 border-2 border-indigo-700/70 rounded-[28px] p-4 space-y-3.5 shadow-xl">
              <div className="flex items-center justify-between text-[11px] text-indigo-300 border-b border-slate-800 pb-2.5">
                <span className="font-semibold text-white">
                  Mobile App Preview
                </span>
                <span className="font-mono text-[10px]">NPR Ready</span>
              </div>

              <div className="bg-indigo-600 rounded-xl p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-indigo-100">
                  <span>Wallet Balance</span>
                  <Wallet className="w-3.5 h-3.5" />
                </div>
                <div className="text-xl font-bold font-mono tabular-nums text-white">
                  {formatMoney(balance, currency)}
                </div>
                <div className="text-[10px] text-indigo-100">
                  eSewa · Khalti · IME Pay · NIMB QR
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-slate-200">Instant Order Tracking</span>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">
                    Active
                  </span>
                </div>
                <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="text-slate-200">Real-Time Push Alerts</span>
                  </div>
                  <span className="font-mono text-[10px] text-indigo-300">
                    Live
                  </span>
                </div>
                <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="text-slate-200">24/7 Support Access</span>
                  </div>
                  <span className="font-mono text-[10px] text-sky-300">
                    NPR
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Column SMM Boost Nepal Footer */}
      <footer className="bg-slate-950 text-slate-300 border-t border-indigo-950 px-4 sm:px-8 pt-12 pb-20">
        <div className="max-w-[1400px] w-full mx-auto space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
            {/* Brand & Direct Contact */}
            <div className="lg:col-span-4 space-y-3">
              <div className="font-display text-lg font-bold text-white">
                SMM Boost Nepal
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                Nepal&apos;s reliable social media growth panel supporting NPR deposits
                via eSewa, Khalti, IME Pay, and NIMB Bank QR.
              </p>
              <div className="space-y-2 pt-1 text-xs">
                <a
                  href="https://wa.me/9779817172993"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Whatsapp:- +977-9817172993</span>
                </a>
                <a
                  href="mailto:sprovider098@gmail.com"
                  className="flex items-center gap-2 text-indigo-300 hover:text-white transition-colors"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>sprovider098@gmail.com</span>
                </a>
              </div>
            </div>

            {/* Quick Links */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Quick Links
              </h3>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToTopAndGo("new-order")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal("about")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openPlatformServices("All")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Our Services
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal("blog")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Read Our Blog
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToTopAndGo("api-docs")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    API
                  </button>
                </li>
              </ul>
            </div>

            {/* Our Services */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Our Services
              </h3>
              <ul className="space-y-2 text-xs text-slate-400">
                {[
                  { label: "TikTok Services", platform: "TikTok" },
                  { label: "Instagram Services", platform: "Instagram" },
                  { label: "YouTube Services", platform: "YouTube" },
                  { label: "Spotify Services", platform: "Spotify" },
                  { label: "Telegram Services", platform: "Telegram" },
                  { label: "Facebook Services", platform: "Facebook" },
                ].map((item) => (
                  <li key={item.label}>
                    <button
                      type="button"
                      onClick={() => openPlatformServices(item.platform)}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Company */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Company
              </h3>
              <ul className="space-y-2 text-xs text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenLegal("privacy")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal("refund")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Refund Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal("faq")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    FAQ
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToTopAndGo("support")}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Contact Us
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-800/80 flex flex-wrap items-start justify-between gap-4 text-xs text-slate-400">
            <div className="space-y-2">
              <div>
                © Copyright 2022-2025 SMM Boost Nepal | All Rights Reserved
              </div>
              {onOpenAdmin && (
                <div>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 hover:bg-indigo-600/20 border border-slate-800 hover:border-indigo-500/40 text-[11px] font-medium text-slate-300 hover:text-indigo-300 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                    Admin Panel
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenLegal("terms")}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
          </div>
        </div>
      </footer>

      {/* Footer & Mobile App Info Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {infoModal === "android"
                  ? "Download for Android"
                  : infoModal === "ios"
                  ? "Download for iOS"
                  : infoModal === "about"
                  ? "About SMM Boost Nepal"
                  : infoModal === "blog"
                  ? "SMM Growth Blog"
                  : infoModal === "refund"
                  ? "Refund Policy"
                  : "Frequently Asked Questions"}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {infoModal === "android" && (
              <div className="text-sm text-slate-600 dark:text-slate-400 space-y-2.5 leading-relaxed">
                <p>Install the SMM Boost Nepal Android web app directly from Chrome:</p>
                <ol className="list-decimal pl-5 space-y-1">
                  <li>Open this panel in Google Chrome on your Android phone.</li>
                  <li>Tap the top-right three-dot menu icon in Chrome.</li>
                  <li>Select <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                  <li>Tap <strong>Install</strong> to launch directly from your home screen.</li>
                </ol>
              </div>
            )}

            {infoModal === "ios" && (
              <div className="text-sm text-slate-600 dark:text-slate-400 space-y-2.5 leading-relaxed">
                <p>Add SMM Boost Nepal to your iPhone or iPad Home Screen:</p>
                <ol className="list-decimal pl-5 space-y-1">
                  <li>Open this panel in Safari on your iOS device.</li>
                  <li>Tap the <strong>Share</strong> icon at the bottom bar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to open full-screen anytime.</li>
                </ol>
              </div>
            )}

            {infoModal === "about" && (
              <div className="text-sm text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
                <p>
                  SMM Boost Nepal provides Nepali creators, agencies, and businesses with fast,
                  transparent social media promotion tools across TikTok, Instagram, YouTube,
                  Facebook, Telegram, and Spotify—priced exclusively in Nepali Rupees (NPR).
                </p>
                <p>
                  For partnerships or custom reseller pricing, email{" "}
                  <strong>sprovider098@gmail.com</strong> or message WhatsApp{" "}
                  <strong>+977-9817172993</strong>.
                </p>
              </div>
            )}

            {infoModal === "blog" && (
              <div className="text-sm text-slate-600 dark:text-slate-400 space-y-3 leading-relaxed">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    01. Pairing High-Retention Views with Organic TikTok Reels
                  </div>
                  <p className="text-xs mt-0.5">
                    Keep accounts public while orders run, use Drip-Feed on large campaigns, and
                    submit consistent daily batch quantities for smooth engagement signals.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    02. Fast QR Fund Approval Checklist (Min रू 100)
                  </div>
                  <p className="text-xs mt-0.5">
                    Always submit your exact eSewa, Khalti, IME Pay, or NIMB Bank Transaction
                    Reference Code immediately after scanning the QR code for rapid Admin verification.
                  </p>
                </div>
              </div>
            )}

            {infoModal === "refund" && (
              <div className="text-sm text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
                <p>
                  If an order is cancelled or cannot be delivered due to service interruption,
                  the remaining NPR amount is automatically refunded to your panel Wallet Balance.
                </p>
                <p>
                  Completed or in-progress orders delivered to private, renamed, or deleted links
                  cannot be refunded once dispatched. Contact Support with your Order ID for partial
                  or refill review.
                </p>
              </div>
            )}

            {infoModal === "faq" && (
              <div className="text-sm text-slate-600 dark:text-slate-400 space-y-2.5 leading-relaxed">
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">
                    What is the minimum deposit?
                  </strong>
                  <p className="text-xs">The minimum deposit is रू 100 NPR via QR or Bank Transfer, verified by Admin.</p>
                </div>
                <div>
                  <strong className="text-slate-900 dark:text-slate-100">
                    How do refills work?
                  </strong>
                  <p className="text-xs">Eligible services include a Refill button inside My Orders for drop protection.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
