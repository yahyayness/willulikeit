// LXMC client v1 (TypeScript port of lifex-traffic-command/client/lxmc.js) — Life-X Measurement Collector.
// Counts successful operations only. Sends: app id, event type, output-format category, idempotency id, UTC time.
// Never: file contents, sensory values, recipes, profiles, predictions, outcomes, personal data or identifiers.
// Fire-and-forget, no cookie, no storage. Global Privacy Control / Do Not Track → nothing is sent.
export type LxmcEvent = "tool_operation_completed" | "file_generated" | "file_exported" | "evaluation_completed" | "report_generated" | "commercial_conversion";
export type LxmcFormat = "pdf" | "csv" | "json" | "mp6" | "jrf" | "png" | "svg" | "zip" | "docx" | "xlsx" | "txt" | "html" | "other";
const FORMATS: LxmcFormat[] = ["pdf", "csv", "json", "mp6", "jrf", "png", "svg", "zip", "docx", "xlsx", "txt", "html", "other"];

export function createLxmc({ app, endpoint = "https://stats.ajinomatrix.com/api/lxmc", disabled = false }: { app: string; endpoint?: string; disabled?: boolean }) {
  const optedOut = () => {
    try { const n = navigator as Navigator & { globalPrivacyControl?: boolean }; return disabled || n.globalPrivacyControl === true || n.doNotTrack === "1"; } catch { return true; }
  };
  const rid = () => { try { return "e-" + crypto.randomUUID(); } catch { return "e-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); } };
  function send(type: LxmcEvent, o: { format?: string; idem?: string } = {}): boolean {
    try {
      if (optedOut()) return false;
      const ev: Record<string, string> = { app, type, idem: /^[A-Za-z0-9_.:-]{8,128}$/.test(String(o.idem || "")) ? String(o.idem) : rid(), at: new Date().toISOString() };
      if (o.format) ev.format = (FORMATS as string[]).includes(o.format) ? o.format : "other";
      const body = JSON.stringify(ev);
      if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: "text/plain" }))) return true;
      fetch(endpoint, { method: "POST", body, keepalive: true, mode: "cors", credentials: "omit", headers: { "Content-Type": "text/plain" } }).catch(() => {});
      return true;
    } catch { return false; }
  }
  return {
    completed: (o?: { idem?: string }) => send("tool_operation_completed", o),
    evaluation: (o?: { idem?: string }) => send("evaluation_completed", o),
    generated: (format: LxmcFormat, o: { idem?: string } = {}) => send("file_generated", { ...o, format }),
    exported: (format: LxmcFormat, o: { idem?: string } = {}) => send("file_exported", { ...o, format }),
    report: (format: LxmcFormat, o: { idem?: string } = {}) => send("report_generated", { ...o, format }),
  };
}

/** WillULikeIt instance. Disabled outside production hosts so local development and previews never count. */
export const lxmc = createLxmc({
  app: "willulikeit",
  disabled: typeof location === "undefined" || !/^(www\.)?willulikeit\.org$/.test(location.hostname),
});
export const formatOf = (mime: string): LxmcFormat => (/json|ndjson/.test(mime) ? "json" : /markdown|text\/plain/.test(mime) ? "txt" : "other");
