export type PlatformName =
  | "Instagram"
  | "TikTok"
  | "YouTube"
  | "X"
  | "Facebook"
  | "Telegram"
  | "LinkedIn"
  | "Spotify"
  | "Twitch"
  | "Discord"
  | "Threads"
  | "Web Traffic";

export type OrderStatus =
  | "Pending"
  | "Processing"
  | "In Progress"
  | "Completed"
  | "Partial"
  | "Cancelled";

export type NavTab =
  | "new-order"
  | "services"
  | "orders"
  | "wallet"
  | "support"
  | "api-docs"
  | "profile"
  | "login"
  | "admin";

export type AdminSection =
  | "dashboard"
  | "users"
  | "services"
  | "orders"
  | "api"
  | "payments"
  | "support"
  | "website"
  | "security"
  | "advanced";

export type CurrencyCode = "NPR";

export const BLUEPRINT_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 160,
  PHOTO_URL_MAX: 500,
  SERVICE_NAME_MIN: 2,
  SERVICE_NAME_MAX: 160,
  PLATFORM_MAX: 40,
  CATEGORY_MAX: 60,
  AVG_TIME_MAX: 60,
  SPEED_MAX: 60,
  REFILL_MAX: 40,
  DESCRIPTION_MAX: 400,
  LINK_MIN: 5,
  LINK_MAX: 500,
  QTY_MIN: 10,
  QTY_MAX: 10_000_000,
  TX_DESC_MAX: 200,
  CREATIVE_TITLE_MAX: 120,
  CREATIVE_PROMPT_MAX: 500,
  SVG_MAX_CHARS: 500_000,
} as const;

export interface SmmService {
  id: string;
  name: string;
  platform: PlatformName | string;
  category: string;
  ratePer1k: number;
  min: number;
  max: number;
  avgTime: string;
  speed: string;
  refill: string;
  dripFeed: boolean;
  status?: "Active" | "Inactive";
  providerId?: string;
  description: string;
  isCustom?: boolean;
  createdBy?: string;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  balance: number;
  totalSpent: number;
  totalOrders: number;
  role: "user" | "admin";
  status: "Active" | "Blocked";
  referralCode?: string;
  referredBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BoostOrder {
  id: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  platform: string;
  link: string;
  quantity: number;
  charge: number;
  startCount: number;
  remains: number;
  dripFeed: boolean;
  dripRuns: number;
  dripInterval: number;
  providerId?: string;
  refillRequested?: boolean;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: "deposit" | "order" | "refund";
  amount: number;
  description: string;
  referenceId: string;
  createdAt?: unknown;
}

export interface PaymentRequest {
  id: string;
  userId: string;
  userDisplayName?: string;
  userEmail: string;
  method: "eSewa" | "Khalti" | "IME Pay" | "Bank Transfer";
  amount: number;
  referenceCode: string;
  note?: string;
  status: "Pending" | "Approved" | "Rejected";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TicketMessage {
  sender: "user" | "admin";
  text: string;
  timestamp: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  subject: string;
  category: "Order Issue" | "Payment" | "API" | "Complaint" | "General";
  priority: "Low" | "Medium" | "High";
  status: "Open" | "Answered" | "Closed";
  messages: TicketMessage[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApiProvider {
  id: string;
  name: string;
  apiUrl: string;
  apiKeyMasked: string;
  balance: number;
  currency: string;
  status: "Active" | "Inactive";
  syncedServices: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CouponCode {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  target: string;
  details: string;
  ipAddress: string;
  createdAt?: unknown;
}

export interface SiteSettings {
  siteName: string;
  logoText: string;
  logoUrl: string;
  faviconUrl: string;
  theme: "light" | "dark";
  heroHeadline: string;
  heroSubtext: string;
  seoTitle: string;
  seoDescription: string;
  contactEmail: string;
  contactPhone: string;
  whatsappUrl: string;
  telegramUrl: string;
  instagramUrl: string;
  termsText: string;
  privacyText: string;
}

export interface PaymentMethodsConfig {
  esewaEnabled: boolean;
  esewaId: string;
  esewaName?: string;
  esewaQrUrl?: string;
  esewaInstructions: string;
  khaltiEnabled: boolean;
  khaltiId: string;
  khaltiName?: string;
  khaltiQrUrl?: string;
  khaltiInstructions: string;
  imePayEnabled: boolean;
  imePayId: string;
  imePayName?: string;
  imePayQrUrl?: string;
  imePayInstructions: string;
  bankEnabled: boolean;
  bankName?: string;
  bankHolderName?: string;
  bankAccountNumber?: string;
  bankQrUrl?: string;
  bankDetails: string;
}

export interface AdvancedSettings {
  autoOrderProcessing: boolean;
  autoRefill: boolean;
  autoStatusUpdates: boolean;
  lowBalanceAlertThreshold: number;
  emailNotifications: boolean;
  smsNotifications: boolean;
  telegramBotEnabled: boolean;
  telegramChatId: string;
  referralCommissionPercent: number;
  affiliateEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  defaultCurrency: CurrencyCode;
}

export interface LayeredCreative {
  id: string;
  userId: string;
  title: string;
  prompt: string;
  platform: string;
  svgContent: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
