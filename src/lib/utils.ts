import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Prevents Open Redirect vulnerabilities by ensuring callbackUrl is a safe
 * relative internal path starting with a single "/".
 */
export function sanitizeCallbackUrl(
  rawUrl: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!rawUrl || typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  // Block protocol-like sequences inside path
  if (/^\/[a-zA-Z]+:/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);
}
