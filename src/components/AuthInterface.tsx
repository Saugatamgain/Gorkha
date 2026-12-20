import React, { useState } from "react";
import { User } from "firebase/auth";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  Wallet,
  X,
  Zap,
} from "lucide-react";

export type AuthInterfaceTab = "login" | "register" | "reset";

interface AuthInterfaceProps {
  tab: AuthInterfaceTab;
  onChangeTab: (tab: AuthInterfaceTab) => void;
  displayName: string;
  onChangeDisplayName: (val: string) => void;
  email: string;
  onChangeEmail: (val: string) => void;
  password: string;
  onChangePassword: (val: string) => void;
  confirmPassword: string;
  onChangeConfirmPassword: (val: string) => void;
  error: string | null;
  successMsg: string | null;
  busy: boolean;
  firebaseUser: User | null;
  onSubmit: (e: React.FormEvent) => void;
  onGoogleSignIn: () => void;
  onRefreshVerification: () => void;
  onResendVerification: () => void;
  onClose?: () => void;
}

export const AuthInterface: React.FC<AuthInterfaceProps> = ({
  tab,
  onChangeTab,
  displayName,
  onChangeDisplayName,
  email,
  onChangeEmail,
  password,
  onChangePassword,
  confirmPassword,
  onChangeConfirmPassword,
  error,
  successMsg,
  busy,
  firebaseUser,
  onSubmit,
  onGoogleSignIn,
  onRefreshVerification,
  onResendVerification,
  onClose,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 w-full">
      {/* Left Branded SMM Boost Nepal Showcase Panel */}
      <div className="lg:col-span-5 bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              SMM Boost Nepal
            </span>
            <span className="font-mono text-[11px] text-indigo-200">
              NPR · रू
            </span>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight leading-snug text-white text-balance">
            Grow Across 12+ Social Platforms in Nepali Rupees
          </h2>

          <p className="text-xs sm:text-sm text-indigo-100/85 leading-relaxed">
            Access your personal NPR wallet, track live boost orders, request
            refills, and load funds using local QR payments.
          </p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-5 text-xs">
          <div className="flex items-start gap-3">
            <Wallet className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">
                Instant NPR Deposits (Min रू 100)
              </div>
              <div className="text-indigo-200/80">
                eSewa, Khalti, IME Pay &amp; NIMB Bank QR transfer
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Zap className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">
                Automated Queue Dispatch
              </div>
              <div className="text-indigo-200/80">
                TikTok, Instagram, YouTube, Spotify, Telegram &amp; Facebook
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">
                Verified Account &amp; API Access
              </div>
              <div className="text-indigo-200/80">
                Personal User ID, live balance ledger &amp; Reseller API v2
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Headphones className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">Direct Nepal Support</div>
              <div className="text-indigo-200/80">
                sprovider098@gmail.com · +977-9817172993
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-200/85">
          <span>sprovider098@gmail.com</span>
          <span>@saugatamghain</span>
        </div>
      </div>

      {/* Right Interactive Auth Form Panel */}
      <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                {tab === "login"
                  ? "User Login"
                  : tab === "register"
                  ? "Register New Account"
                  : "Reset Password"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tab === "login"
                  ? "Sign in with your email & password or Google account"
                  : tab === "register"
                  ? "Create your free SMM Boost Nepal panel account"
                  : "Receive a password reset link in your email inbox"}
              </p>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close login window"
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Segmented Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(
              [
                { id: "login", label: "Login" },
                { id: "register", label: "Register New" },
                { id: "reset", label: "Reset Password" },
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTab(t.id)}
                  className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={onSubmit} className="space-y-3.5">
            {tab === "register" && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={displayName}
                    onChange={(e) => onChangeDisplayName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => onChangeEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            {tab !== "reset" && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  {tab === "login" && (
                    <button
                      type="button"
                      onClick={() => onChangeTab("reset")}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => onChangePassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {tab === "register" && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => onChangeConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((s) => !s)}
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 space-y-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
                {firebaseUser && !firebaseUser.emailVerified && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onResendVerification}
                      className="px-3 py-1.5 border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 font-semibold rounded-md cursor-pointer"
                    >
                      Resend Verification
                    </button>
                    <button
                      type="button"
                      onClick={onRefreshVerification}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-md cursor-pointer"
                    >
                      Refresh Verification
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Please wait..."
                : tab === "login"
                ? "Sign In to Panel"
                : tab === "register"
                ? "Create Account"
                : "Send Password Reset Email"}
            </button>
          </form>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={busy}
            onClick={onGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <p className="text-[11px] text-center text-slate-500">
            {tab === "login" ? (
              <>
                New to SMM Boost Nepal?{" "}
                <button
                  type="button"
                  onClick={() => onChangeTab("register")}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  Register New Account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => onChangeTab("login")}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
