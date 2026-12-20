import React, { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, KeyRound, Plug, RefreshCw, Zap } from "lucide-react";

interface ApiDocsViewProps {
  uid?: string;
  onRequireAuth?: () => void;
  onNotice?: (msg: string) => void;
}

export const ApiDocsView: React.FC<ApiDocsViewProps> = ({
  uid,
  onRequireAuth,
  onNotice,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [liveKey, setLiveKey] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const endpointUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/v2`
      : "https://smmboostnepal.com/api/v2";

  useEffect(() => {
    if (!uid) {
      setConnected(false);
      setMaskedKey(null);
      setLiveKey(null);
      return;
    }
    fetch(`/api/user/api-key/status?uid=${encodeURIComponent(uid)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { connected?: boolean; masked?: string | null } | null) => {
        if (data?.connected) {
          setConnected(true);
          setMaskedKey(data.masked || null);
        }
      })
      .catch(() => undefined);
  }, [uid]);

  const tokenDisplay = liveKey
    ? liveKey
    : maskedKey
    ? maskedKey
    : uid
    ? `sbn_live_${uid.slice(0, 12)}`
    : "CONNECT_API_KEY_TO_VIEW";

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleConnectApiKey = async () => {
    setApiError(null);
    setTestResult(null);
    if (!uid) {
      onRequireAuth?.();
      return;
    }
    setConnecting(true);
    try {
      const res = await fetch("/api/user/api-key/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        key?: string;
        masked?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.key) {
        setApiError(data.error || "Could not connect API key.");
        return;
      }
      setConnected(true);
      setLiveKey(data.key);
      setMaskedKey(data.masked || null);
      onNotice?.("API key connected cleanly. You can now copy or test it.");
    } catch {
      setApiError("Unable to reach the API server.");
    } finally {
      setConnecting(false);
    }
  };

  const handleTestConnection = async () => {
    setApiError(null);
    setTestResult(null);
    if (!liveKey) {
      setApiError("Click Connect API Key first so your active token can be tested live.");
      return;
    }
    setTesting(true);
    try {
      const res = await fetch("/api/v2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: liveKey, action: "balance" }),
      });
      const data = (await res.json()) as {
        balance?: string;
        currency?: string;
        error?: string;
      };
      if (!res.ok || data.error) {
        setApiError(data.error || "API connection test failed.");
        return;
      }
      setTestResult(
        `Connected! API Balance verified: ${data.balance} ${data.currency || "NPR"}`
      );
    } catch {
      setApiError("API endpoint unreachable.");
    } finally {
      setTesting(false);
    }
  };

  const addOrderSnippet = `curl -X POST ${endpointUrl} \\
  -H "Content-Type: application/json" \\
  -d '{
    "key": "${tokenDisplay}",
    "action": "add",
    "service": 101,
    "link": "https://instagram.com/brandname",
    "quantity": 1000
  }'`;

  const statusSnippet = `curl -X POST ${endpointUrl} \\
  -H "Content-Type: application/json" \\
  -d '{
    "key": "${tokenDisplay}",
    "action": "status",
    "order": "ORD_849201"
  }'`;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              SMM Boost Nepal Reseller API v2
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Connect your panel API key to automate orders, check live NPR balance,
              or link child panels via JSON POST requests.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={connecting}
              onClick={handleConnectApiKey}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Plug className="w-4 h-4" />
              {connecting
                ? "Connecting..."
                : connected
                ? "Reconnect / Rotate API Key"
                : "Connect API Key"}
            </button>
            {liveKey && (
              <button
                type="button"
                disabled={testing}
                onClick={handleTestConnection}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5 text-indigo-600" />
                {testing ? "Testing..." : "Test Connection"}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="text-xs text-slate-500">HTTP Method &amp; Endpoint</div>
            <div className="mt-1 font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
              POST {endpointUrl}
            </div>
          </div>

          <div className="p-3.5 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <KeyRound className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Your API Key Status:</span>
                <span
                  className={
                    connected
                      ? "font-semibold text-emerald-600"
                      : "font-semibold text-amber-600"
                  }
                >
                  {connected ? "Connected" : "Not Connected"}
                </span>
              </div>
              <div className="mt-1 font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                {tokenDisplay}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => copyText("token", tokenDisplay)}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                title="Copy API key"
              >
                {copiedKey === "token" ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              {connected && (
                <button
                  type="button"
                  onClick={handleConnectApiKey}
                  disabled={connecting}
                  className="p-2 text-slate-500 hover:text-indigo-600 cursor-pointer"
                  title="Generate new key"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {apiError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
            {apiError}
          </div>
        )}

        {testResult && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{testResult}</span>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              01. Place Boost Order (action: &quot;add&quot;)
            </h3>
            <button
              type="button"
              onClick={() => copyText("add", addOrderSnippet)}
              className="text-xs text-indigo-600 hover:underline cursor-pointer"
            >
              {copiedKey === "add" ? "Copied" : "Copy cURL"}
            </button>
          </div>
          <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto">
            {addOrderSnippet}
          </pre>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              02. Check Order Status (action: &quot;status&quot;)
            </h3>
            <button
              type="button"
              onClick={() => copyText("status", statusSnippet)}
              className="text-xs text-indigo-600 hover:underline cursor-pointer"
            >
              {copiedKey === "status" ? "Copied" : "Copy cURL"}
            </button>
          </div>
          <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto">
            {statusSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
};
