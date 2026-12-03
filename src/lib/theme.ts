import type { CSSProperties } from "react";
import type { ThemeConfig } from "@/types/database";

export interface ThemePreset {
  id: string;
  name: string;
  config: ThemeConfig;
}

export const DEFAULT_THEME: ThemeConfig = {
  preset: "festive-red",
  primary: "#E11D48",
  secondary: "#F59E0B",
  background: "#FFFBF5",
  surface: "#FFFFFF",
  text: "#1F2937",
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "festive-red",
    name: "Festive Red & Gold",
    config: DEFAULT_THEME,
  },
  {
    id: "pine-emerald",
    name: "Pine Emerald",
    config: {
      preset: "pine-emerald",
      primary: "#047857",
      secondary: "#D97706",
      background: "#F2FBF7",
      surface: "#FFFFFF",
      text: "#111827",
    },
  },
  {
    id: "midnight-gold",
    name: "Midnight Champagne",
    config: {
      preset: "midnight-gold",
      primary: "#1E3A8A",
      secondary: "#EAB308",
      background: "#F5F7FF",
      surface: "#FFFFFF",
      text: "#0F172A",
    },
  },
  {
    id: "royal-violet",
    name: "Royal Party Violet",
    config: {
      preset: "royal-violet",
      primary: "#7C3AED",
      secondary: "#EC4899",
      background: "#FAF5FF",
      surface: "#FFFFFF",
      text: "#1F2937",
    },
  },
  {
    id: "sunset-coral",
    name: "Warm Coral",
    config: {
      preset: "sunset-coral",
      primary: "#EA580C",
      secondary: "#FACC15",
      background: "#FFF7ED",
      surface: "#FFFFFF",
      text: "#1C1917",
    },
  },
  {
    id: "minimal-slate",
    name: "Corporate Minimal",
    config: {
      preset: "minimal-slate",
      primary: "#0F172A",
      secondary: "#3B82F6",
      background: "#F8FAFC",
      surface: "#FFFFFF",
      text: "#0F172A",
    },
  },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === "string" && HEX_COLOR_RE.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

export function normalizeThemeConfig(raw?: Partial<ThemeConfig> | null): ThemeConfig {
  return {
    preset: typeof raw?.preset === "string" ? raw.preset : DEFAULT_THEME.preset,
    primary: sanitizeHexColor(raw?.primary, DEFAULT_THEME.primary),
    secondary: sanitizeHexColor(raw?.secondary, DEFAULT_THEME.secondary),
    background: sanitizeHexColor(raw?.background, DEFAULT_THEME.background),
    surface: sanitizeHexColor(raw?.surface, DEFAULT_THEME.surface),
    text: sanitizeHexColor(raw?.text, DEFAULT_THEME.text),
    drawModeUi: raw?.drawModeUi === "self_draw" ? "self_draw" : "live_stage",
  };
}

export function themeToCssVars(raw?: Partial<ThemeConfig> | null): CSSProperties {
  const theme = normalizeThemeConfig(raw);
  return {
    "--event-primary": theme.primary,
    "--event-secondary": theme.secondary,
    "--event-bg": theme.background,
    "--event-surface": theme.surface,
    "--event-text": theme.text,
  } as CSSProperties;
}
