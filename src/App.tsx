import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  ListOrdered,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Shield,
  Sun,
  User as UserIcon,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  isAdminEmail,
  OperationType,
  resetUserPasswordEmail,
  sendVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from "./firebase";
import { BUILTIN_SERVICES } from "./data/smmServices";
import {
  AdminSection,
  AdvancedSettings,
  BoostOrder,
  CurrencyCode,
  NavTab,
  PaymentMethodsConfig,
  PaymentRequest,
  SiteSettings,
  SmmService,
  SupportTicket,
  UserAccount,
  WalletTransaction,
} from "./types";
import { formatMoney } from "./utils/currency";
import { NewOrderView } from "./components/NewOrderView";
import { ServicesCatalogView } from "./components/ServicesCatalogView";
import { OrdersView } from "./components/OrdersView";
import { WalletView } from "./components/WalletView";
import { SupportView } from "./components/SupportView";
import { ApiDocsView } from "./components/ApiDocsView";
import { ProfileView } from "./components/ProfileView";
import { ADMIN_TABS, AdminPanelView } from "./components/AdminPanelView";
import { LandingFooterSection } from "./components/LandingFooterSection";
import { AuthInterface } from "./components/AuthInterface";

type AccentMode = "indigo" | "violet" | "blue" | "emerald";

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: "SMM Boost Nepal",
  logoText: "SMM Boost Nepal",
  logoUrl: "",
  faviconUrl: "",
  theme: "light",
  heroHeadline: "SMM Boost Nepal Workspace",
  heroSubtext: "Order social growth services in Nepali Rupee (NPR).",
  seoTitle: "SMM Boost Nepal — Social Media Growth Panel",
  seoDescription:
    "SMM Boost Nepal social media growth panel with eSewa, Khalti, IME Pay, and NIMB Bank QR deposits in NPR.",
  contactEmail: "sprovider098@gmail.com",
  contactPhone: "+977-9817172993",
  whatsappUrl: "https://wa.me/9779817172993",
  telegramUrl: "https://t.me/saugatamghain",
  instagramUrl: "",
  termsText:
    "Orders are processed automatically upon wallet deduction. Ensure target accounts remain public during active campaigns. Deposits require Admin verification.",
  privacyText:
    "We collect only your profile identity, order history, and wallet ledger records needed to fulfill campaigns.",
};

const DEFAULT_ADVANCED_SETTINGS: AdvancedSettings = {
  autoOrderProcessing: true,
  autoRefill: true,
  autoStatusUpdates: true,
  lowBalanceAlertThreshold: 500,
  emailNotifications: true,
  smsNotifications: false,
  telegramBotEnabled: false,
  telegramChatId: "",
  referralCommissionPercent: 5,
  affiliateEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: "Scheduled platform maintenance is in progress. Please check back shortly.",
  defaultCurrency: "NPR",
};

const DEFAULT_PAYMENT_CONFIG: PaymentMethodsConfig = {
  esewaEnabled: true,
  esewaId: "9817182993",
  esewaName: "Januka Amgain",
  esewaQrUrl: "/assets/aistudio/image_8b5bc289.png",
  esewaInstructions:
    "Scan the eSewa QR code or send to 9817182993 (Januka Amgain), then enter your Transaction Code below for Admin approval.",
  khaltiEnabled: true,
  khaltiId: "9817182993",
  khaltiName: "Januka Amgain",
  khaltiQrUrl: "",
  khaltiInstructions:
    "Scan the Khalti QR or send to 9817182993 (Januka Amgain), then submit your Khalti Reference ID for Admin approval.",
  imePayEnabled: true,
  imePayId: "9817182993",
  imePayName: "Januka Amgain",
  imePayQrUrl: "",
  imePayInstructions:
    "Scan the IME Pay QR or send to 9817182993 (Januka Amgain), then submit your Reference Number for Admin approval.",
  bankEnabled: true,
  bankName: "NIMB Bank",
  bankHolderName: "Saugat Amgain",
  bankAccountNumber: "21905440256667",
  bankQrUrl: "/assets/aistudio/image_c3419b82.png",
  bankDetails:
    "NIMB Bank (Nepal Investment Mega Bank) · Account Name: Saugat Amgain · Account Number: 21905440256667",
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof PlusCircle }> = [
  { id: "new-order", label: "New Order", icon: PlusCircle },
  { id: "services", label: "All Services", icon: LayoutGrid },
  { id: "orders", label: "My Orders", icon: ListOrdered },
  { id: "wallet", label: "Add Funds", icon: Wallet },
  { id: "support", label: "Support", icon: LifeBuoy },
  { id: "api-docs", label: "API Docs", icon: Code2 },
  { id: "profile", label: "Profile", icon: UserIcon },
];

function mergePaymentConfig(
  incoming?: Partial<PaymentMethodsConfig> | null
): PaymentMethodsConfig {
  if (!incoming) return DEFAULT_PAYMENT_CONFIG;
  return {
    ...DEFAULT_PAYMENT_CONFIG,
    ...incoming,
    esewaId:
      !incoming.esewaId || incoming.esewaId === "9800000000"
        ? DEFAULT_PAYMENT_CONFIG.esewaId
        : incoming.esewaId,
    esewaName: incoming.esewaName || DEFAULT_PAYMENT_CONFIG.esewaName,
    esewaQrUrl: incoming.esewaQrUrl || DEFAULT_PAYMENT_CONFIG.esewaQrUrl,
    khaltiId:
      !incoming.khaltiId || incoming.khaltiId === "9800000000"
        ? DEFAULT_PAYMENT_CONFIG.khaltiId
        : incoming.khaltiId,
    khaltiName: incoming.khaltiName || DEFAULT_PAYMENT_CONFIG.khaltiName,
    imePayId:
      !incoming.imePayId || incoming.imePayId === "9800000000"
        ? DEFAULT_PAYMENT_CONFIG.imePayId
        : incoming.imePayId,
    imePayName: incoming.imePayName || DEFAULT_PAYMENT_CONFIG.imePayName,
    bankName:
      !incoming.bankName || incoming.bankName === "NIMB Bank (Januka Amgain)"
        ? DEFAULT_PAYMENT_CONFIG.bankName
        : incoming.bankName,
    bankHolderName:
      incoming.bankHolderName || DEFAULT_PAYMENT_CONFIG.bankHolderName,
    bankAccountNumber:
      incoming.bankAccountNumber || DEFAULT_PAYMENT_CONFIG.bankAccountNumber,
    bankDetails:
      !incoming.bankDetails ||
      incoming.bankDetails.includes("Account Holder: Januka Amgain") ||
      incoming.bankDetails.includes("Global IME Bank")
        ? DEFAULT_PAYMENT_CONFIG.bankDetails
        : incoming.bankDetails,
    bankQrUrl: incoming.bankQrUrl || DEFAULT_PAYMENT_CONFIG.bankQrUrl,
  };
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>("new-order");
  const [adminSection, setAdminSection] = useState<AdminSection>("dashboard");
  const [adminMenuOpen, setAdminMenuOpen] = useState(true);
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | undefined>(
    undefined
  );
  const [servicePlatformFilter, setServicePlatformFilter] = useState<string>("All");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [accentMode, setAccentMode] = useState<AccentMode>(() => {
    try {
      const saved = localStorage.getItem("sbn_accent_mode");
      if (saved === "violet" || saved === "blue" || saved === "emerald") {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return "indigo";
  });
  const currency: CurrencyCode = "NPR";
  const [toast, setToast] = useState<string | null>(null);
  const [legalModal, setLegalModal] = useState<"terms" | "privacy" | null>(null);
  const [copiedContact, setCopiedContact] = useState<string | null>(null);

  // User Login / Register / Reset Password Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register" | "reset">("login");
  const [authDisplayName, setAuthDisplayName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccessMsg, setAuthSuccessMsg] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Firestore synced collections
  const [customServices, setCustomServices] = useState<SmmService[]>([]);
  const [orders, setOrders] = useState<BoostOrder[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [siteSettings, setSiteSettings] =
    useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [advancedSettings, setAdvancedSettings] = useState<AdvancedSettings>(
    DEFAULT_ADVANCED_SETTINGS
  );
  const [paymentConfig, setPaymentConfig] = useState<PaymentMethodsConfig>(
    DEFAULT_PAYMENT_CONFIG
  );

  const isAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    (userAccount?.role === "admin" || isAdminEmail(firebaseUser?.email));

  // Open Admin gate only via explicit #admin / /admin route or Alt+Shift+A (never shown in normal user sidebar)
  useEffect(() => {
    const checkAdminRoute = () => {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      if (path === "/admin" || hash === "#admin" || params.get("admin") === "1") {
        setActiveTab("admin");
      }
    };
    checkAdminRoute();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setActiveTab("admin");
      }
    };
    window.addEventListener("hashchange", checkAdminRoute);
    window.addEventListener("popstate", checkAdminRoute);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("hashchange", checkAdminRoute);
      window.removeEventListener("popstate", checkAdminRoute);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Simple Username & Password Admin Gate state (Bearer token stored only in JS memory)
  const [adminAuthStatus, setAdminAuthStatus] = useState<{
    loaded: boolean;
    mode: "env" | "claimed" | "unclaimed";
    usernameHint: string;
  }>({
    loaded: false,
    mode: "unclaimed",
    usernameHint: ADMIN_EMAIL,
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminLoginUsername, setAdminLoginUsername] = useState(ADMIN_EMAIL);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");
  const [adminPasswordError, setAdminPasswordError] = useState<string | null>(null);

  const showAdminControls = isAdmin || Boolean(adminToken);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  // Sync dark mode and color mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (accentMode === "indigo") {
      root.removeAttribute("data-accent");
    } else {
      root.setAttribute("data-accent", accentMode);
    }
    try {
      localStorage.setItem("sbn_accent_mode", accentMode);
    } catch {
      // ignore storage errors
    }
  }, [accentMode]);

  useEffect(() => {
    if (userAccount && activeTab === "login") {
      setActiveTab("new-order");
    }
  }, [userAccount, activeTab]);

  // Load public settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const [siteSnap, advSnap, paySnap, serverPayRes] = await Promise.all([
          getDoc(doc(db, "settings", "site")),
          getDoc(doc(db, "settings", "advanced")),
          getDoc(doc(db, "settings", "payment_methods")),
          fetch("/api/payment-config")
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        if (siteSnap.exists()) {
          const data = siteSnap.data() as SiteSettings;
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...data });
          setDarkMode(data.theme === "dark");
          if (data.seoTitle) document.title = data.seoTitle;
        }
        if (advSnap.exists()) {
          const adv = advSnap.data() as AdvancedSettings;
          setAdvancedSettings({
            ...DEFAULT_ADVANCED_SETTINGS,
            ...adv,
            defaultCurrency: "NPR",
          });
        }
        const serverCfg =
          (serverPayRes as { config?: Partial<PaymentMethodsConfig> | null } | null)
            ?.config || null;
        if (paySnap.exists()) {
          setPaymentConfig(
            mergePaymentConfig({
              ...(paySnap.data() as Partial<PaymentMethodsConfig>),
              ...(serverCfg || {}),
            })
          );
        } else if (serverCfg) {
          setPaymentConfig(mergePaymentConfig(serverCfg));
        }
      } catch {
        // Public settings default smoothly when not yet customized
      }
    };
    loadSettings();
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        if (!user.emailVerified) {
          setUserAccount(null);
          setAuthReady(true);
          return;
        }
        const userRef = doc(db, "users", user.uid);
        try {
          const snap = await getDoc(userRef);
          const isBootstrappedAdmin = isAdminEmail(user.email);
          if (!snap.exists()) {
            const newProfile: UserAccount = {
              uid: user.uid,
              displayName: (user.displayName || (isBootstrappedAdmin ? "Admin" : "Member")).slice(0, 120),
              email: (user.email || "").slice(0, 160),
              photoURL: (user.photoURL || "").slice(0, 500),
              balance: 0,
              totalSpent: 0,
              totalOrders: 0,
              role: isBootstrappedAdmin ? "admin" : "user",
              status: "Active",
              referralCode: user.uid.slice(0, 8).toUpperCase(),
            };
            await setDoc(userRef, {
              ...newProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setUserAccount(newProfile);
          } else {
            const existing = snap.data() as UserAccount;
            if (isBootstrappedAdmin && existing.role !== "admin") {
              await setDoc(
                userRef,
                { role: "admin", updatedAt: serverTimestamp() },
                { merge: true }
              );
              setUserAccount({ ...existing, role: "admin" });
            } else {
              setUserAccount(existing);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
      } else {
        setUserAccount(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Authenticated User Subscriptions
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid || !firebaseUser?.emailVerified) {
      setCustomServices([]);
      setOrders([]);
      setTransactions([]);
      setPaymentRequests([]);
      setTickets([]);
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, "users", uid),
        (snap) => {
          if (snap.exists()) {
            setUserAccount(snap.data() as UserAccount);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, "services"), orderBy("createdAt", "desc"), limit(100)),
        (snap) => {
          setCustomServices(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SmmService, "id">),
              isCustom: true,
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "services")
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, "orders"),
          where("userId", "==", uid),
          orderBy("createdAt", "desc"),
          limit(50)
        ),
        (snap) => {
          setOrders(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<BoostOrder, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "orders")
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, "transactions"),
          where("userId", "==", uid),
          orderBy("createdAt", "desc"),
          limit(50)
        ),
        (snap) => {
          setTransactions(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<WalletTransaction, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "transactions")
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, "payment_requests"),
          where("userId", "==", uid),
          orderBy("createdAt", "desc"),
          limit(25)
        ),
        (snap) => {
          setPaymentRequests(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PaymentRequest, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "payment_requests")
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, "support_tickets"),
          where("userId", "==", uid),
          orderBy("updatedAt", "desc"),
          limit(30)
        ),
        (snap) => {
          setTickets(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SupportTicket, "id">),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "support_tickets")
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Check server Admin authentication mode (env secrets vs claimed username/password)
  useEffect(() => {
    fetch("/api/admin/auth-status")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: { mode?: "env" | "claimed" | "unclaimed"; usernameHint?: string } | null
        ) => {
          if (d?.mode) {
            setAdminAuthStatus({
              loaded: true,
              mode: d.mode,
              usernameHint: d.usernameHint || "",
            });
            if (d.usernameHint) {
              setAdminLoginUsername(d.usernameHint);
            }
          } else {
            setAdminAuthStatus((prev) => ({ ...prev, loaded: true }));
          }
        }
      )
      .catch(() => {
        setAdminAuthStatus((prev) => ({ ...prev, loaded: true }));
      });
  }, []);

  const allServices = useMemo(
    () => [...customServices, ...BUILTIN_SERVICES],
    [customServices]
  );

  const openAuthModal = (tab: "login" | "register" | "reset" = "login") => {
    setAuthModalTab(tab);
    setAuthError(null);
    setAuthSuccessMsg(null);
    setAuthModalOpen(true);
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      setAuthModalOpen(false);
      showNotice("Signed in with Google.");
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        const msg = "Sign-in popup closed before completing. Click Sign in to retry.";
        setAuthError(msg);
        showNotice(msg);
        return;
      }
      if (code === "auth/popup-blocked") {
        const msg = "Pop-up was blocked by your browser. Please allow pop-ups and try again.";
        setAuthError(msg);
        showNotice(msg);
        return;
      }
      const message =
        err instanceof Error ? err.message : "Google Sign-in could not be completed.";
      setAuthError(message);
      showNotice(message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAuthFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccessMsg(null);
    const email = authEmail.trim();
    if (!email || !email.includes("@")) {
      setAuthError("Enter a valid email address.");
      return;
    }

    if (authModalTab === "reset") {
      setAuthBusy(true);
      try {
        await resetUserPasswordEmail(email);
        setAuthSuccessMsg(`Password reset email sent to ${email}. Check your inbox.`);
        showNotice(`Password reset link sent to ${email}.`);
      } catch (err: unknown) {
        setAuthError(
          err instanceof Error ? err.message : "Could not send password reset email."
        );
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (authPassword.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }

    if (authModalTab === "register") {
      if (authDisplayName.trim().length < 2) {
        setAuthError("Enter your full name (at least 2 characters).");
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setAuthError("Passwords do not match.");
        return;
      }
      setAuthBusy(true);
      try {
        await signUpWithEmail(authDisplayName.trim(), email, authPassword);
        setAuthPassword("");
        setAuthConfirmPassword("");
        setAuthSuccessMsg(
          `Account created for ${email}. A verification link has been sent to your email — click it, then click 'Refresh Verification'.`
        );
        showNotice("Account created! Please verify your email.");
      } catch (err: unknown) {
        setAuthError(
          err instanceof Error ? err.message : "Could not register account."
        );
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    setAuthBusy(true);
    try {
      const cred = await signInWithEmail(email, authPassword);
      setAuthPassword("");
      if (!cred.user.emailVerified) {
        setAuthSuccessMsg(
          "Your email is not verified yet. Check your inbox or click Resend Verification."
        );
      } else {
        setAuthModalOpen(false);
        showNotice("Signed in successfully.");
      }
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : "Invalid email or password."
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshEmailVerification = async () => {
    if (!auth.currentUser) return;
    setAuthBusy(true);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        setAuthModalOpen(false);
        showNotice("Email verified! Loading your workspace...");
        window.location.reload();
      } else {
        setAuthError("Email still shows as unverified. Click the link sent to your inbox first.");
      }
    } catch {
      setAuthError("Could not refresh verification state.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPasswordError(null);
    const uname = adminLoginUsername.trim();
    if (uname.length < 3) {
      setAdminPasswordError("Enter a valid username (minimum 3 characters).");
      return;
    }

    if (adminAuthStatus.mode === "unclaimed") {
      if (adminPasswordInput.length < 6) {
        setAdminPasswordError("Create a password with at least 6 characters.");
        return;
      }
      if (adminPasswordInput !== adminPasswordConfirm) {
        setAdminPasswordError("Passwords do not match.");
        return;
      }
      try {
        const res = await fetch("/api/admin/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: uname,
            password: adminPasswordInput,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          username?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token) {
          setAdminPasswordError(data.error || "Could not set up Admin account.");
          return;
        }
        setAdminToken(data.token);
        setAdminUsername(data.username || uname);
        setAdminAuthStatus({
          loaded: true,
          mode: "claimed",
          usernameHint: data.username || uname,
        });
        setAdminPasswordInput("");
        setAdminPasswordConfirm("");
        showNotice("Admin username & password saved. Panel unlocked.");
      } catch {
        setAdminPasswordError("Unable to reach authentication server.");
      }
      return;
    }

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: uname,
          password: adminPasswordInput,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setAdminPasswordError(data.error || "Invalid username or password.");
        return;
      }
      setAdminToken(data.token);
      setAdminUsername(data.username || uname);
      setAdminPasswordInput("");
      showNotice("Admin Panel unlocked.");
    } catch {
      setAdminPasswordError("Unable to reach authentication server.");
    }
  };

  const activeNavTitle =
    activeTab === "admin"
      ? `Admin Panel · ${
          ADMIN_TABS.find((t) => t.id === adminSection)?.label || "1. Dashboard"
        }`
      : activeTab === "login"
      ? "User Login & Registration"
      : NAV_ITEMS.find((i) => i.id === activeTab)?.label || "Dashboard";

  const copyQuickContact = (key: string, value: string, label: string) => {
    navigator.clipboard.writeText(value);
    setCopiedContact(key);
    showNotice(`${label} (${value}) copied.`);
    setTimeout(() => {
      setCopiedContact((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading workspace...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800 shrink-0">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {siteSettings.siteName}
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === "services") setServicePlatformFilter("All");
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}

          {!userAccount && (
            <button
              type="button"
              onClick={() => setActiveTab("login")}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === "login"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              Login / Register
            </button>
          )}

          {showAdminControls && (
            <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("admin");
                  setAdminMenuOpen((open) => (activeTab === "admin" ? !open : true));
                }}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === "admin"
                    ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Shield className="w-4 h-4 shrink-0" />
                  Admin Panel
                </span>
                {adminMenuOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>

              {adminMenuOpen && (
                <div className="pl-2 space-y-0.5 pt-1">
                  {ADMIN_TABS.map((tab) => {
                    const selected =
                      activeTab === "admin" && adminSection === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setAdminSection(tab.id);
                          setActiveTab("admin");
                        }}
                        className={`w-full text-left px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer ${
                          selected
                            ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Color Mode</span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "indigo", label: "SMM Boost Indigo", swatch: "#4f46e5" },
                  { id: "violet", label: "Royal Violet", swatch: "#7c3aed" },
                  { id: "blue", label: "Cobalt Blue", swatch: "#2563eb" },
                  { id: "emerald", label: "Nepal Emerald", swatch: "#059669" },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  aria-label={c.label}
                  onClick={() => setAccentMode(c.id)}
                  style={{ backgroundColor: c.swatch }}
                  className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                    accentMode === c.id
                      ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110"
                      : "opacity-75 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>

          {userAccount ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {userAccount.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {userAccount.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={signOutUser}
                  title="Sign out"
                  className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
              <div className="p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] space-y-1">
                <div className="flex items-center justify-between gap-1 font-mono text-slate-500">
                  <span className="truncate">ID: {userAccount.uid}</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyQuickContact("sidebarUid", userAccount.uid, "User ID")
                    }
                    className="p-0.5 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer shrink-0"
                    title="Copy User ID"
                  >
                    {copiedContact === "sidebarUid" ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">ID Balance</span>
                  <span className="font-mono font-bold text-indigo-600 tabular-nums">
                    {formatMoney(userAccount.balance, currency)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Login
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-full bg-white dark:bg-slate-900 h-full p-4 flex flex-col justify-between z-10 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <span className="font-display font-bold text-base">
                  {siteSettings.siteName}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === "services") setServicePlatformFilter("All");
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                        activeTab === item.id
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
                {!userAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("login");
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      activeTab === "login"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    Login / Register
                  </button>
                )}
                {showAdminControls && (
                  <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("admin");
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold rounded-lg ${
                        activeTab === "admin"
                          ? "bg-slate-900 text-white"
                          : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <Shield className="w-4 h-4" />
                      Admin Panel
                    </button>
                    <div className="pl-2 space-y-0.5">
                      {ADMIN_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setAdminSection(tab.id);
                            setActiveTab("admin");
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs rounded-lg ${
                            activeTab === "admin" && adminSection === tab.id
                              ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 font-semibold"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </nav>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 dark:text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 whitespace-nowrap truncate">
              Workspace <span className="mx-1.5">/</span>{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {activeNavTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 rounded-lg text-slate-700 dark:text-slate-300">
              NPR (रू)
            </span>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {userAccount ? (
              <button
                type="button"
                onClick={() => setActiveTab("wallet")}
                title={`User ID: ${userAccount.uid} · Click to add NPR funds`}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-mono font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {formatMoney(userAccount.balance, currency)}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login / Register
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              aria-label="Open profile"
              title="My Profile"
              className={`w-9 h-9 rounded-full border flex items-center justify-center overflow-hidden transition-colors shrink-0 cursor-pointer ${
                activeTab === "profile"
                  ? "border-indigo-600 ring-2 ring-indigo-600/20"
                  : "border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {userAccount?.photoURL ? (
                <img
                  src={userAccount.photoURL}
                  alt={userAccount.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              )}
            </button>
          </div>
        </header>

        {/* Unverified Email Prompt Banner */}
        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-amber-900 dark:text-amber-200">
              Verification email sent to <strong>{firebaseUser.email}</strong>. Click the link in your email to activate your User ID &amp; NPR Wallet.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await sendVerificationEmail();
                  showNotice("Verification email resent.");
                }}
                className="px-3 py-1.5 border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 rounded-lg font-semibold cursor-pointer"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={handleRefreshEmailVerification}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg font-semibold cursor-pointer"
              >
                I Verified, Refresh
              </button>
            </div>
          </div>
        )}

        {/* Maintenance Mode Banner */}
        {advancedSettings.maintenanceMode && !isAdmin ? (
          <main className="flex-1 p-8 flex items-center justify-center">
            <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
              <h1 className="text-lg font-bold">Maintenance in Progress</h1>
              <p className="text-sm text-slate-500">
                {advancedSettings.maintenanceMessage}
              </p>
            </div>
          </main>
        ) : (
          <main className="flex-1 p-4 sm:p-8 pb-8 max-w-[1400px] w-full mx-auto space-y-6">
            {activeTab === "new-order" && (
              <NewOrderView
                services={allServices}
                userAccount={userAccount}
                currency={currency}
                initialServiceId={preselectedServiceId}
                onOrderSuccess={showNotice}
                onRequireAuth={() => openAuthModal("login")}
                onNavigateToWallet={() => setActiveTab("wallet")}
              />
            )}

            {activeTab === "services" && (
              <ServicesCatalogView
                services={allServices}
                userAccount={userAccount}
                currency={currency}
                initialPlatform={servicePlatformFilter}
                onSelectService={(id) => {
                  setPreselectedServiceId(id);
                  setActiveTab("new-order");
                }}
                onRequireAuth={() => openAuthModal("login")}
                onServiceAdded={showNotice}
              />
            )}

            {activeTab === "orders" && (
              <OrdersView
                orders={orders}
                userAccount={userAccount}
                currency={currency}
                onOrderNotice={showNotice}
                onRequireAuth={() => openAuthModal("login")}
              />
            )}

            {activeTab === "wallet" && (
              <WalletView
                userAccount={userAccount}
                transactions={transactions}
                paymentRequests={paymentRequests}
                paymentConfig={paymentConfig}
                currency={currency}
                onWalletUpdated={showNotice}
                onRequireAuth={() => openAuthModal("login")}
              />
            )}

            {activeTab === "support" && (
              <SupportView
                userAccount={userAccount}
                tickets={tickets}
                onTicketNotice={showNotice}
                onRequireAuth={() => openAuthModal("login")}
              />
            )}

            {activeTab === "api-docs" && (
              <ApiDocsView
                uid={firebaseUser?.uid}
                onRequireAuth={() => openAuthModal("login")}
                onNotice={showNotice}
              />
            )}

            {activeTab === "profile" && (
              <ProfileView
                userAccount={userAccount}
                orders={orders}
                transactions={transactions}
                paymentRequests={paymentRequests}
                tickets={tickets}
                currency={currency}
                darkMode={darkMode}
                onToggleDarkMode={() => setDarkMode((d) => !d)}
                accentMode={accentMode}
                onChangeAccentMode={setAccentMode}
                onNotice={showNotice}
                onRequireAuth={() => openAuthModal("login")}
                onSignOut={signOutUser}
                onNavigate={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === "login" && (
              <div className="max-w-4xl mx-auto">
                <AuthInterface
                  tab={authModalTab}
                  onChangeTab={(next) => {
                    setAuthModalTab(next);
                    setAuthError(null);
                    setAuthSuccessMsg(null);
                  }}
                  displayName={authDisplayName}
                  onChangeDisplayName={setAuthDisplayName}
                  email={authEmail}
                  onChangeEmail={setAuthEmail}
                  password={authPassword}
                  onChangePassword={setAuthPassword}
                  confirmPassword={authConfirmPassword}
                  onChangeConfirmPassword={setAuthConfirmPassword}
                  error={authError}
                  successMsg={authSuccessMsg}
                  busy={authBusy}
                  firebaseUser={firebaseUser}
                  onSubmit={handleAuthFormSubmit}
                  onGoogleSignIn={handleGoogleSignIn}
                  onRefreshVerification={handleRefreshEmailVerification}
                  onResendVerification={async () => {
                    await sendVerificationEmail();
                    showNotice("Verification email resent.");
                  }}
                />
              </div>
            )}

            {activeTab === "admin" && (
              adminToken ? (
                <AdminPanelView
                  section={adminSection}
                  onChangeSection={setAdminSection}
                  adminUser={
                    userAccount || {
                      uid: "local_admin",
                      displayName: adminUsername || "Admin",
                      email: adminUsername || ADMIN_EMAIL,
                      balance: 0,
                      totalSpent: 0,
                      totalOrders: 0,
                      role: "admin",
                      status: "Active",
                    }
                  }
                  adminToken={adminToken}
                  adminUsername={adminUsername || ADMIN_EMAIL}
                  cloudSyncEnabled={isAdmin}
                  onConnectCloudSync={handleGoogleSignIn}
                  onTokenRotated={(nextToken, nextUser) => {
                    setAdminToken(nextToken);
                    setAdminUsername(nextUser);
                    setAdminLoginUsername(nextUser);
                  }}
                  services={allServices}
                  siteSettings={siteSettings}
                  advancedSettings={advancedSettings}
                  paymentConfig={paymentConfig}
                  currency={currency}
                  onNotice={showNotice}
                  onLockAdmin={() => {
                    setAdminToken(null);
                    setAdminPasswordInput("");
                    setActiveTab("new-order");
                    if (window.location.hash === "#admin") {
                      window.history.replaceState(null, "", window.location.pathname);
                    }
                  }}
                />
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 max-w-md mx-auto space-y-5">
                  <div className="text-center space-y-2">
                    <Shield className="w-9 h-9 text-indigo-600 mx-auto" />
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {!adminAuthStatus.loaded
                        ? "Loading Admin Login..."
                        : adminAuthStatus.mode === "unclaimed"
                        ? "Set Admin Username & Password"
                        : "Admin Panel Login"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {adminAuthStatus.mode === "unclaimed"
                        ? "No Google verification needed. Set your Admin username and password once to open the Admin Panel."
                        : "Enter your Admin username and password to open the Admin Panel."}
                    </p>
                  </div>

                  {adminAuthStatus.loaded && (
                    <form onSubmit={handleAdminGateSubmit} className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Username
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={adminLoginUsername}
                          onChange={(e) => setAdminLoginUsername(e.target.value)}
                          placeholder="e.g. sprovider098@gmail.com"
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={adminPasswordInput}
                          onChange={(e) => setAdminPasswordInput(e.target.value)}
                          placeholder={
                            adminAuthStatus.mode === "unclaimed"
                              ? "Create password (min 6 characters)"
                              : "Enter password"
                          }
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                        />
                      </div>
                      {adminAuthStatus.mode === "unclaimed" && (
                        <div>
                          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Confirm Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={adminPasswordConfirm}
                            onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                            placeholder="Confirm password"
                            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 rounded-lg"
                          />
                        </div>
                      )}
                      {adminPasswordError && (
                        <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
                          {adminPasswordError}
                        </div>
                      )}
                      <button
                        type="submit"
                        className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
                      >
                        {adminAuthStatus.mode === "unclaimed"
                          ? "Save & Open Admin Panel"
                          : "Open Admin Panel"}
                      </button>
                    </form>
                  )}
                </div>
              )
            )}
          </main>
        )}

        <LandingFooterSection
          balance={userAccount?.balance || 0}
          currency={currency}
          onNavigateTab={(tab) => setActiveTab(tab)}
          onNavigateService={(platform) => {
            setServicePlatformFilter(platform);
            setActiveTab("services");
          }}
          onOpenLegal={(type) => setLegalModal(type)}
          onOpenAdmin={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            setActiveTab("admin");
          }}
        />
      </div>

      {/* Left Side Floating WhatsApp Contact (9817172993) */}
      <div className="fixed bottom-3 left-3 lg:left-[272px] z-40 flex items-center bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-emerald-200 dark:border-emerald-800 rounded-xl shadow-sm overflow-hidden">
        <a
          href="https://wa.me/9779817172993"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
        >
          <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2.4 21.6l4.58-1.16A9.93 9.93 0 1 0 12.04 2Zm5.78 14.08c-.24.67-1.41 1.29-1.95 1.37-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.26-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-3 0-1.43.75-2.13 1.02-2.42.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.14.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.15.27.1 1.7.8 1.99.95.29.15.48.22.55.34.07.12.07.7-.17 1.37Z" />
            </svg>
          </span>
          <div className="leading-tight">
            <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
              WhatsApp
            </div>
            <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              9817172993
            </div>
          </div>
        </a>
        <button
          type="button"
          onClick={() => copyQuickContact("whatsapp", "9817172993", "WhatsApp number")}
          className="px-2 py-2.5 border-l border-emerald-100 dark:border-emerald-900 text-slate-400 hover:text-emerald-600 cursor-pointer"
          title="Copy WhatsApp number"
        >
          {copiedContact === "whatsapp" ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Right Side Floating Telegram Contact (@saugatamghain) */}
      <div className="fixed bottom-3 right-3 lg:right-6 z-40 flex items-center bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-sky-200 dark:border-sky-800 rounded-xl shadow-sm overflow-hidden">
        <a
          href="https://t.me/saugatamghain"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 px-3 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors"
        >
          <span className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42Z" />
            </svg>
          </span>
          <div className="leading-tight">
            <div className="text-[10px] font-medium text-sky-700 dark:text-sky-300">
              Telegram
            </div>
            <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              @saugatamghain
            </div>
          </div>
        </a>
        <button
          type="button"
          onClick={() => copyQuickContact("telegram", "@saugatamghain", "Telegram username")}
          className="px-2 py-2.5 border-l border-sky-100 dark:border-sky-900 text-slate-400 hover:text-sky-600 cursor-pointer"
          title="Copy Telegram username"
        >
          {copiedContact === "telegram" ? (
            <Check className="w-3.5 h-3.5 text-sky-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Toast Notification (Positioned safely clear of right Telegram dock) */}
      {toast && (
        <div className="fixed top-20 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg text-xs font-medium">
          {toast}
        </div>
      )}

      {/* User Login / Register New / Reset Password Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-4xl w-full my-auto">
            <AuthInterface
              tab={authModalTab}
              onChangeTab={(next) => {
                setAuthModalTab(next);
                setAuthError(null);
                setAuthSuccessMsg(null);
              }}
              displayName={authDisplayName}
              onChangeDisplayName={setAuthDisplayName}
              email={authEmail}
              onChangeEmail={setAuthEmail}
              password={authPassword}
              onChangePassword={setAuthPassword}
              confirmPassword={authConfirmPassword}
              onChangeConfirmPassword={setAuthConfirmPassword}
              error={authError}
              successMsg={authSuccessMsg}
              busy={authBusy}
              firebaseUser={firebaseUser}
              onSubmit={handleAuthFormSubmit}
              onGoogleSignIn={handleGoogleSignIn}
              onRefreshVerification={handleRefreshEmailVerification}
              onResendVerification={async () => {
                await sendVerificationEmail();
                showNotice("Verification email resent.");
              }}
              onClose={() => setAuthModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Terms / Privacy Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-semibold">
                {legalModal === "terms" ? "Terms & Conditions" : "Privacy Policy"}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
              {legalModal === "terms"
                ? siteSettings.termsText
                : siteSettings.privacyText}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
