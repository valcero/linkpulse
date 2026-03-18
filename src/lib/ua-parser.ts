/**
 * Lightweight user-agent parser — no external dependencies.
 * Extracts browser family and device type from the UA string.
 */

export function parseBrowser(ua: string | null): string {
  if (!ua) return "unknown";

  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("OPR/") || ua.includes("Opera/")) return "Opera";
  if (ua.includes("Chrome/") && !ua.includes("Edg/")) return "Chrome";
  if (ua.includes("Safari/") && !ua.includes("Chrome/")) return "Safari";
  if (ua.includes("curl/")) return "curl";
  return "other";
}

export function parseDevice(ua: string | null): string {
  if (!ua) return "unknown";

  if (/mobile|android|iphone|ipod/i.test(ua)) return "mobile";
  if (/tablet|ipad/i.test(ua)) return "tablet";
  if (/bot|crawler|spider|crawling/i.test(ua)) return "bot";
  return "desktop";
}
