import "dotenv/config";
import express from "express";
import crypto from "crypto";
import dns from "dns/promises";
import fs from "fs";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";
import { BUILTIN_SERVICES } from "./src/data/smmServices.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const DATA_DIR = path.resolve(__dirname, ".data");
const CRED_FILE = path.join(DATA_DIR, "admin-cred.json");
const WORKSPACE_FILE = path.join(DATA_DIR, "admin-workspace.json");
const PROVIDER_SECRETS_FILE = path.join(DATA_DIR, "provider-secrets.json");
const PANEL_KEYS_FILE = path.join(DATA_DIR, "panel-v2-keys.json");
const PANEL_ORDERS_FILE = path.join(DATA_DIR, "panel-v2-orders.json");
const PAYMENT_CONFIG_FILE = path.join(DATA_DIR, "payment-config.json");
const PAYMENT_REQUESTS_FILE = path.join(DATA_DIR, "payment-requests.json");
const USER_CREDENTIALS_FILE = path.join(DATA_DIR, "user-credentials.json");

const FREE_SANDBOX_CATALOG = BUILTIN_SERVICES.map((svc) => ({
  service: Number(svc.id),
  name: svc.name,
  platform: svc.platform,
  category: svc.category,
  rate: svc.ratePer1k.toFixed(2),
  min: svc.min,
  max: svc.max,
  refill: svc.refill,
}));

interface ClaimedAdminCred {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readClaimedCred(): ClaimedAdminCred | null {
  try {
    if (!fs.existsSync(CRED_FILE)) return null;
    const raw = fs.readFileSync(CRED_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ClaimedAdminCred>;
    if (
      typeof parsed.username === "string" &&
      typeof parsed.salt === "string" &&
      typeof parsed.passwordHash === "string"
    ) {
      return parsed as ClaimedAdminCred;
    }
    return null;
  } catch {
    return null;
  }
}

function writeClaimedCred(cred: ClaimedAdminCred) {
  ensureDataDir();
  fs.writeFileSync(CRED_FILE, JSON.stringify(cred, null, 2), { mode: 0o600 });
}

function getEnvAdminCreds(): { username: string; password: string } | null {
  const u = process.env.ADMIN_USERNAME?.trim();
  const p = process.env.ADMIN_PASSWORD?.trim();
  if (u && p) return { username: u, password: p };
  return null;
}

function verifyPasswordPlain(candidate: string, expected: string): boolean {
  const salt = crypto.randomBytes(16);
  const a = crypto.scryptSync(candidate, salt, 64);
  const b = crypto.scryptSync(expected, salt, 64);
  return crypto.timingSafeEqual(a, b);
}

function verifyPasswordHash(candidate: string, saltHex: string, hashHex: string): boolean {
  const expectedBuf = Buffer.from(hashHex, "hex");
  const candidateBuf = crypto.scryptSync(candidate, saltHex, 64);
  if (expectedBuf.length !== candidateBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}

function signAdminToken(username: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({ sub: username, iat: now, exp: now + 1000 * 60 * 60 * 12 }),
    "utf-8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { sub: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || !decoded.exp || decoded.exp < Date.now()) return null;
    return { sub: decoded.sub };
  } catch {
    return null;
  }
}

function requireAdminBearer(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const verified = token ? verifyAdminToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  (req as express.Request & { adminUsername?: string }).adminUsername = verified.sub;
  next();
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), { mode: 0o600 });
}

function isDisallowedIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/i, "");
  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  if (
    lower === "::" ||
    lower === "::1" ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("ff")
  ) {
    return true;
  }
  return false;
}

async function validateExternalSmmUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only https:// or http:// provider endpoints are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Embedded URL credentials are not permitted.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Private or loopback provider hostnames are blocked.");
  }
  if (net.isIP(host)) {
    if (isDisallowedIp(host)) {
      throw new Error("Private or loopback IP addresses are blocked.");
    }
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isDisallowedIp(entry.address))) {
    throw new Error("Provider hostname resolves to a restricted network address.");
  }
  return parsed;
}

async function callExternalSmmV2(
  rawUrl: string,
  apiKey: string,
  action: "balance" | "services"
) {
  const safeUrl = await validateExternalSmmUrl(rawUrl);
  const body = new URLSearchParams({ key: apiKey, action });
  const resp = await fetch(safeUrl.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    throw new Error(`Provider returned HTTP ${resp.status}.`);
  }
  return (await resp.json()) as unknown;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: false }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get("/api/admin/auth-status", (_req, res) => {
    const claimed = readClaimedCred();
    if (claimed) {
      res.json({ mode: "claimed", usernameHint: claimed.username });
      return;
    }
    const envCred = getEnvAdminCreds();
    if (envCred) {
      res.json({ mode: "env", usernameHint: "" });
      return;
    }
    res.json({ mode: "unclaimed", usernameHint: "sprovider098@gmail.com" });
  });

  app.post("/api/admin/claim", (req, res) => {
    if (readClaimedCred()) {
      res.status(409).json({
        error: "Admin account is already claimed. Sign in with your username and password.",
      });
      return;
    }
    if (getEnvAdminCreds()) {
      res.status(409).json({
        error: "Admin credentials are managed via server environment Secrets.",
      });
      return;
    }
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (username.length < 3 || username.length > 120) {
      res.status(400).json({ error: "Enter a valid username (3 to 120 characters)." });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: "Password must be 6 to 128 characters." });
      return;
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");
    writeClaimedCred({
      username,
      salt,
      passwordHash,
      updatedAt: new Date().toISOString(),
    });
    const token = signAdminToken(username);
    res.json({ ok: true, token, username });
  });

  app.post("/api/admin/login", (req, res) => {
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!username || !password) {
      res.status(400).json({ error: "Username and password are required." });
      return;
    }

    const claimed = readClaimedCred();
    if (claimed) {
      const userOk = username.toLowerCase() === claimed.username.toLowerCase();
      const passOk = verifyPasswordHash(password, claimed.salt, claimed.passwordHash);
      if (!userOk || !passOk) {
        res.status(401).json({ error: "Invalid username or password." });
        return;
      }
      res.json({ ok: true, token: signAdminToken(claimed.username), username: claimed.username });
      return;
    }

    const envCred = getEnvAdminCreds();
    if (envCred) {
      const userOk = username.toLowerCase() === envCred.username.toLowerCase();
      const passOk = verifyPasswordPlain(password, envCred.password);
      if (!userOk || !passOk) {
        res.status(401).json({ error: "Invalid username or password." });
        return;
      }
      res.json({ ok: true, token: signAdminToken(envCred.username), username: envCred.username });
      return;
    }

    res.status(400).json({ error: "Admin account has not been set up yet." });
  });

  app.post("/api/admin/change-credentials", requireAdminBearer, (req, res) => {
    const body = req.body as {
      currentPassword?: unknown;
      newUsername?: unknown;
      newPassword?: unknown;
    };
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const rawNewUsername =
      typeof body?.newUsername === "string" ? body.newUsername.trim() : "";
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

    const claimed = readClaimedCred();
    const envCred = getEnvAdminCreds();
    const activeUsername = claimed?.username || envCred?.username || "admin";

    if (claimed) {
      if (!verifyPasswordHash(currentPassword, claimed.salt, claimed.passwordHash)) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }
    } else if (envCred) {
      if (!verifyPasswordPlain(currentPassword, envCred.password)) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }
    } else {
      res.status(400).json({ error: "No admin credentials configured yet." });
      return;
    }

    if (rawNewUsername && (rawNewUsername.length < 3 || rawNewUsername.length > 120)) {
      res.status(400).json({ error: "Username must be 3 to 120 characters." });
      return;
    }
    const nextUsername = rawNewUsername ? rawNewUsername.slice(0, 120) : activeUsername;

    if (newPassword.length > 0 && (newPassword.length < 6 || newPassword.length > 128)) {
      res.status(400).json({ error: "New password must be 6 to 128 characters." });
      return;
    }

    if (!newPassword && nextUsername === activeUsername) {
      res.status(400).json({ error: "Enter a new username or a new password to update." });
      return;
    }

    let nextSalt: string;
    let nextHash: string;
    if (newPassword.length >= 6) {
      nextSalt = crypto.randomBytes(16).toString("hex");
      nextHash = crypto.scryptSync(newPassword, nextSalt, 64).toString("hex");
    } else if (claimed) {
      nextSalt = claimed.salt;
      nextHash = claimed.passwordHash;
    } else {
      nextSalt = crypto.randomBytes(16).toString("hex");
      nextHash = crypto.scryptSync(currentPassword, nextSalt, 64).toString("hex");
    }

    writeClaimedCred({
      username: nextUsername,
      salt: nextSalt,
      passwordHash: nextHash,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true, token: signAdminToken(nextUsername), username: nextUsername });
  });

  app.get("/api/admin/workspace", requireAdminBearer, (_req, res) => {
    try {
      if (!fs.existsSync(WORKSPACE_FILE)) {
        res.json({ workspace: null });
        return;
      }
      const data = JSON.parse(fs.readFileSync(WORKSPACE_FILE, "utf-8"));
      res.json({ workspace: data });
    } catch {
      res.json({ workspace: null });
    }
  });

  app.put("/api/admin/workspace", requireAdminBearer, (req, res) => {
    try {
      const payload = req.body as Record<string, unknown>;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        res.status(400).json({ error: "Invalid workspace payload." });
        return;
      }
      ensureDataDir();
      fs.writeFileSync(WORKSPACE_FILE, JSON.stringify(payload, null, 2), { mode: 0o600 });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Could not save admin workspace." });
    }
  });

  app.get("/api/payment-config", (_req, res) => {
    const config = readJsonFile<Record<string, unknown> | null>(
      PAYMENT_CONFIG_FILE,
      null
    );
    res.json({ config });
  });

  app.put("/api/admin/payment-config", requireAdminBearer, (req, res) => {
    try {
      const payload = req.body as Record<string, unknown>;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        res.status(400).json({ error: "Invalid payment config payload." });
        return;
      }
      writeJsonFile(PAYMENT_CONFIG_FILE, payload);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Could not save payment config." });
    }
  });

  app.post("/api/payment-requests", (req, res) => {
    try {
      const body = req.body as {
        id?: unknown;
        userId?: unknown;
        userDisplayName?: unknown;
        userEmail?: unknown;
        method?: unknown;
        amount?: unknown;
        referenceCode?: unknown;
        note?: unknown;
      };
      const id =
        typeof body?.id === "string" && body.id.trim()
          ? body.id.trim().slice(0, 128)
          : `pay_${Date.now().toString(36)}`;
      const userId = typeof body?.userId === "string" ? body.userId.trim().slice(0, 128) : "";
      const userDisplayName =
        typeof body?.userDisplayName === "string"
          ? body.userDisplayName.trim().slice(0, 120)
          : "User";
      const userEmail =
        typeof body?.userEmail === "string" ? body.userEmail.trim().slice(0, 160) : "";
      const method = typeof body?.method === "string" ? body.method.trim() : "";
      const amount = Number(body?.amount);
      const referenceCode =
        typeof body?.referenceCode === "string"
          ? body.referenceCode.trim().slice(0, 120)
          : "";
      const note = typeof body?.note === "string" ? body.note.trim().slice(0, 300) : "";

      const allowedMethods = new Set(["eSewa", "Khalti", "IME Pay", "Bank Transfer"]);
      if (!userId || !userEmail || !allowedMethods.has(method)) {
        res.status(400).json({ error: "Valid user and payment method are required." });
        return;
      }
      if (Number.isNaN(amount) || amount < 100 || amount > 10_000_000) {
        res.status(400).json({ error: "Amount must be at least रू 100." });
        return;
      }
      if (referenceCode.length < 2) {
        res.status(400).json({ error: "Transaction reference code is required." });
        return;
      }

      const existing = readJsonFile<Array<Record<string, unknown>>>(
        PAYMENT_REQUESTS_FILE,
        []
      );
      const record = {
        id,
        userId,
        userDisplayName,
        userEmail,
        method,
        amount: Number(amount.toFixed(2)),
        referenceCode,
        note,
        status: "Pending",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const filtered = existing.filter((item) => item.id !== id);
      filtered.unshift(record);
      writeJsonFile(PAYMENT_REQUESTS_FILE, filtered.slice(0, 200));
      res.json({ ok: true, request: record });
    } catch {
      res.status(500).json({ error: "Could not record payment request." });
    }
  });

  app.get("/api/admin/payment-requests", requireAdminBearer, (_req, res) => {
    const requests = readJsonFile<Array<Record<string, unknown>>>(
      PAYMENT_REQUESTS_FILE,
      []
    );
    res.json({ requests });
  });

  app.post("/api/admin/payment-requests/:id/decision", requireAdminBearer, (req, res) => {
    try {
      const targetId = req.params.id;
      const body = req.body as { status?: unknown };
      const nextStatus =
        body?.status === "Approved" || body?.status === "Rejected"
          ? body.status
          : null;
      if (!nextStatus) {
        res.status(400).json({ error: "Status must be Approved or Rejected." });
        return;
      }
      const existing = readJsonFile<Array<Record<string, unknown>>>(
        PAYMENT_REQUESTS_FILE,
        []
      );
      const updated = existing.map((item) =>
        item.id === targetId
          ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
          : item
      );
      writeJsonFile(PAYMENT_REQUESTS_FILE, updated);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Could not update payment status." });
    }
  });

  app.post("/api/admin/users/:uid/reset-password", requireAdminBearer, (req, res) => {
    try {
      const uid = req.params.uid.trim().slice(0, 128);
      const body = req.body as { email?: unknown; newPassword?: unknown };
      const email = typeof body?.email === "string" ? body.email.trim().slice(0, 160) : "";
      const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
      if (!uid || !email) {
        res.status(400).json({ error: "Valid user ID and email are required." });
        return;
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: "New password must be 6 to 128 characters." });
        return;
      }
      const salt = crypto.randomBytes(16).toString("hex");
      const passwordHash = crypto.scryptSync(newPassword, salt, 64).toString("hex");
      const store = readJsonFile<Record<string, unknown>>(USER_CREDENTIALS_FILE, {});
      store[uid] = {
        uid,
        email,
        salt,
        passwordHash,
        resetAt: new Date().toISOString(),
      };
      writeJsonFile(USER_CREDENTIALS_FILE, store);
      res.json({ ok: true, uid, email, resetAt: new Date().toISOString() });
    } catch {
      res.status(500).json({ error: "Could not reset user password." });
    }
  });

  // --- Built-in Free Panel SMM API v2 + External SMM Proxy ---
  app.get("/api/admin/smm/env-status", requireAdminBearer, (_req, res) => {
    const url = process.env.SMM_PROVIDER_URL?.trim();
    const key = process.env.SMM_PROVIDER_API_KEY?.trim();
    let urlHost = "";
    try {
      if (url) urlHost = new URL(url).hostname;
    } catch {
      urlHost = "";
    }
    res.json({
      configured: Boolean(url && key),
      urlHost,
    });
  });

  app.get("/api/user/api-key/status", (req, res) => {
    const uid = typeof req.query.uid === "string" ? req.query.uid.trim().slice(0, 128) : "";
    if (!uid) {
      res.json({ connected: false, masked: null });
      return;
    }
    const existing = readJsonFile<
      Array<{ id: string; uid?: string; keyHash: string; masked: string; createdAt: string }>
    >(PANEL_KEYS_FILE, []);
    const found = existing.find((item) => item.uid === uid);
    res.json({
      connected: Boolean(found),
      masked: found ? found.masked : null,
      createdAt: found ? found.createdAt : null,
    });
  });

  app.post("/api/user/api-key/connect", (req, res) => {
    const body = req.body as { uid?: unknown };
    const uid = typeof body?.uid === "string" ? body.uid.trim().slice(0, 128) : "";
    if (!uid || uid.length < 4) {
      res.status(400).json({ error: "Please sign in to connect your API key." });
      return;
    }
    const rawKey = `sbn_live_${crypto.randomBytes(16).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
    const masked = `${rawKey.slice(0, 12)}••••${rawKey.slice(-4)}`;
    const existing = readJsonFile<
      Array<{ id: string; uid?: string; keyHash: string; masked: string; createdAt: string }>
    >(PANEL_KEYS_FILE, []);
    const filtered = existing.filter((item) => item.uid !== uid);
    const createdAt = new Date().toISOString();
    filtered.unshift({
      id: `ukey_${Date.now().toString(36)}`,
      uid,
      keyHash,
      masked,
      createdAt,
    });
    writeJsonFile(PANEL_KEYS_FILE, filtered.slice(0, 100));
    res.json({ ok: true, connected: true, key: rawKey, masked, createdAt });
  });

  app.post("/api/admin/smm/create-free-key", requireAdminBearer, (_req, res) => {
    const rawKey = `sbn_free_${crypto.randomBytes(16).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
    const masked = `${rawKey.slice(0, 12)}••••${rawKey.slice(-4)}`;
    const existing = readJsonFile<Array<{ id: string; keyHash: string; masked: string; createdAt: string }>>(
      PANEL_KEYS_FILE,
      []
    );
    existing.unshift({
      id: `key_${Date.now().toString(36)}`,
      keyHash,
      masked,
      createdAt: new Date().toISOString(),
    });
    writeJsonFile(PANEL_KEYS_FILE, existing.slice(0, 100));
    res.json({ ok: true, key: rawKey, masked });
  });

  app.post("/api/admin/smm/connect-provider", requireAdminBearer, async (req, res) => {
    try {
      const body = req.body as {
        name?: unknown;
        apiUrl?: unknown;
        apiKey?: unknown;
      };
      const name = typeof body?.name === "string" ? body.name.trim().slice(0, 100) : "";
      const apiUrl = typeof body?.apiUrl === "string" ? body.apiUrl.trim() : "";
      const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
      if (!name || !apiUrl || !apiKey) {
        res.status(400).json({ error: "Provider name, API URL, and API key are required." });
        return;
      }
      await validateExternalSmmUrl(apiUrl);
      const masked =
        apiKey.length >= 8
          ? `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`
          : "••••••••";
      const providerId = `prov_${Date.now().toString(36)}`;
      let verifiedBalance = 0;
      let balanceCurrency = "USD";
      let verifiedLive = false;
      try {
        const check = (await callExternalSmmV2(apiUrl, apiKey, "balance")) as {
          balance?: string | number;
          currency?: string;
          error?: string;
        };
        if (check && !check.error && check.balance !== undefined) {
          verifiedBalance = Number(check.balance) || 0;
          balanceCurrency = String(check.currency || "USD");
          verifiedLive = true;
        }
      } catch {
        verifiedLive = false;
      }
      const secrets = readJsonFile<Record<string, { apiUrl: string; apiKey: string }>>(
        PROVIDER_SECRETS_FILE,
        {}
      );
      secrets[providerId] = { apiUrl, apiKey };
      writeJsonFile(PROVIDER_SECRETS_FILE, secrets);
      res.json({
        ok: true,
        providerId,
        name,
        apiUrl,
        masked,
        balance: verifiedBalance,
        currency: balanceCurrency,
        verifiedLive,
      });
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Invalid provider endpoint URL.",
      });
    }
  });

  app.post("/api/admin/smm/save-provider-key", requireAdminBearer, async (req, res) => {
    try {
      const body = req.body as { providerId?: unknown; apiUrl?: unknown; apiKey?: unknown };
      const providerId = typeof body?.providerId === "string" ? body.providerId.trim() : "";
      const apiUrl = typeof body?.apiUrl === "string" ? body.apiUrl.trim() : "";
      const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
      if (!providerId || !apiUrl || !apiKey) {
        res.status(400).json({ error: "Provider ID, URL, and API key are required." });
        return;
      }
      await validateExternalSmmUrl(apiUrl);
      const secrets = readJsonFile<Record<string, { apiUrl: string; apiKey: string }>>(
        PROVIDER_SECRETS_FILE,
        {}
      );
      secrets[providerId] = { apiUrl, apiKey };
      writeJsonFile(PROVIDER_SECRETS_FILE, secrets);
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Invalid provider endpoint URL.",
      });
    }
  });

  app.post("/api/admin/smm/check-balance", requireAdminBearer, async (req, res) => {
    try {
      const body = req.body as {
        providerId?: unknown;
        useEnv?: unknown;
        useFreeSandbox?: unknown;
      };
      if (body?.useFreeSandbox) {
        res.json({ ok: true, balance: 100000, currency: "NPR" });
        return;
      }
      let targetUrl = "";
      let targetKey = "";
      if (body?.useEnv) {
        targetUrl = process.env.SMM_PROVIDER_URL?.trim() || "";
        targetKey = process.env.SMM_PROVIDER_API_KEY?.trim() || "";
      } else if (typeof body?.providerId === "string") {
        const secrets = readJsonFile<Record<string, { apiUrl: string; apiKey: string }>>(
          PROVIDER_SECRETS_FILE,
          {}
        );
        const found = secrets[body.providerId];
        if (found) {
          targetUrl = found.apiUrl;
          targetKey = found.apiKey;
        }
      }
      if (!targetUrl || !targetKey) {
        res.status(400).json({
          error: "Provider API key is not configured on the server yet.",
        });
        return;
      }
      const data = (await callExternalSmmV2(targetUrl, targetKey, "balance")) as {
        balance?: string | number;
        currency?: string;
        error?: string;
      };
      if (data?.error) {
        res.status(400).json({ error: String(data.error) });
        return;
      }
      res.json({
        ok: true,
        balance: Number(data?.balance ?? 0) || 0,
        currency: String(data?.currency || "USD"),
      });
    } catch (err: unknown) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to check provider balance.",
      });
    }
  });

  app.post("/api/admin/smm/fetch-services", requireAdminBearer, async (req, res) => {
    try {
      const body = req.body as {
        providerId?: unknown;
        useEnv?: unknown;
        useFreeSandbox?: unknown;
      };
      if (body?.useFreeSandbox) {
        res.json({
          ok: true,
          services: FREE_SANDBOX_CATALOG.map((item) => ({
            name: item.name,
            platform: item.platform,
            category: item.category,
            ratePer1k: Number(item.rate),
            min: item.min,
            max: item.max,
            refill: item.refill,
          })),
        });
        return;
      }
      let targetUrl = "";
      let targetKey = "";
      if (body?.useEnv) {
        targetUrl = process.env.SMM_PROVIDER_URL?.trim() || "";
        targetKey = process.env.SMM_PROVIDER_API_KEY?.trim() || "";
      } else if (typeof body?.providerId === "string") {
        const secrets = readJsonFile<Record<string, { apiUrl: string; apiKey: string }>>(
          PROVIDER_SECRETS_FILE,
          {}
        );
        const found = secrets[body.providerId];
        if (found) {
          targetUrl = found.apiUrl;
          targetKey = found.apiKey;
        }
      }
      if (!targetUrl || !targetKey) {
        res.status(400).json({
          error: "Provider API key is not configured on the server yet.",
        });
        return;
      }
      const raw = await callExternalSmmV2(targetUrl, targetKey, "services");
      if (!Array.isArray(raw)) {
        const errMsg =
          typeof raw === "object" && raw !== null && "error" in raw
            ? String((raw as { error: unknown }).error)
            : "Provider did not return a valid services array.";
        res.status(400).json({ error: errMsg });
        return;
      }
      const normalized = raw.slice(0, 40).map((entry: Record<string, unknown>) => {
        const nm = String(entry?.name || "SMM Service").slice(0, 160);
        const cat = String(entry?.category || "General").slice(0, 60);
        const lower = `${nm} ${cat}`.toLowerCase();
        const platform = lower.includes("tiktok")
          ? "TikTok"
          : lower.includes("youtube")
          ? "YouTube"
          : lower.includes("telegram")
          ? "Telegram"
          : lower.includes("facebook")
          ? "Facebook"
          : lower.includes("twitter") || lower.includes(" x ")
          ? "X"
          : lower.includes("spotify")
          ? "Spotify"
          : "Instagram";
        const min = Math.max(1, parseInt(String(entry?.min ?? "50"), 10) || 50);
        const max = Math.max(min, parseInt(String(entry?.max ?? "50000"), 10) || 50000);
        return {
          name: nm,
          platform,
          category: cat,
          ratePer1k: Math.max(0.001, parseFloat(String(entry?.rate ?? "1.5")) || 1.5),
          min,
          max,
          refill: entry?.refill ? "30-Day Refill" : "No Refill",
        };
      });
      res.json({ ok: true, services: normalized });
    } catch (err: unknown) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to fetch provider services.",
      });
    }
  });

  app.post("/api/v2", (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const key = typeof body.key === "string" ? body.key.trim() : "";
    const action = typeof body.action === "string" ? body.action.trim().toLowerCase() : "";
    if (!key) {
      res.status(401).json({ error: "API key is required." });
      return;
    }
    const candidateHash = crypto.createHash("sha256").update(key).digest("hex");
    const keys = readJsonFile<Array<{ keyHash: string }>>(PANEL_KEYS_FILE, []);
    const matched = keys.some((k) => {
      const a = Buffer.from(k.keyHash, "hex");
      const b = Buffer.from(candidateHash, "hex");
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
    if (!matched) {
      res.status(401).json({ error: "Invalid API key." });
      return;
    }

    if (action === "balance") {
      res.json({ balance: "100000.00", currency: "NPR" });
      return;
    }
    if (action === "services") {
      res.json(FREE_SANDBOX_CATALOG);
      return;
    }
    if (action === "add") {
      const serviceId = parseInt(String(body.service ?? "0"), 10);
      const link = typeof body.link === "string" ? body.link.trim() : "";
      const quantity = parseInt(String(body.quantity ?? "0"), 10);
      const svc = FREE_SANDBOX_CATALOG.find((s) => s.service === serviceId);
      if (!svc) {
        res.status(400).json({ error: "Unknown service ID." });
        return;
      }
      if (!link || quantity < svc.min || quantity > svc.max) {
        res.status(400).json({ error: "Invalid link or quantity out of range." });
        return;
      }
      const orderId = `VS${Date.now().toString().slice(-6)}`;
      const charge = Number(((quantity / 1000) * Number(svc.rate)).toFixed(2));
      const orders = readJsonFile<Record<string, unknown>>(PANEL_ORDERS_FILE, {});
      orders[orderId] = {
        charge: String(charge),
        start_count: "0",
        status: "In progress",
        remains: String(quantity),
        currency: "NPR",
      };
      writeJsonFile(PANEL_ORDERS_FILE, orders);
      res.json({ order: orderId });
      return;
    }
    if (action === "status") {
      const orderId = typeof body.order === "string" ? body.order.trim() : String(body.order ?? "");
      const orders = readJsonFile<Record<string, unknown>>(PANEL_ORDERS_FILE, {});
      if (!orders[orderId]) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      res.json(orders[orderId]);
      return;
    }
    res.status(400).json({ error: "Unsupported action. Use balance, services, add, or status." });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SMM Boost Nepal server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
