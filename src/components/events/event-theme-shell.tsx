import type { ThemeConfig } from "@/types/database";
import { themeToCssVars } from "@/lib/theme";

interface EventThemeShellProps {
  theme?: Partial<ThemeConfig> | null;
  children: React.ReactNode;
}

/**
 * Applies per-room Dynamic CSS Variables immediately to the page subtree so
 * every group's Invite page, Room Home, Manage, Settings, and Draw pages match
 * their custom brand palette.
 */
export function EventThemeShell({ theme, children }: EventThemeShellProps) {
  return (
    <div
      style={{
        ...themeToCssVars(theme),
        backgroundColor: "var(--event-bg)",
        color: "var(--event-text)",
      }}
      className="min-h-[calc(100vh-4rem)] transition-colors duration-200"
    >
      {children}
    </div>
  );
}
