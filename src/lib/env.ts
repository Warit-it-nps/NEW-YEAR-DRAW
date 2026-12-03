function requireFirstEnv(names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value && value.trim().length > 0) {
      return value.trim();
    }
  }
  throw new Error(`Missing required environment variable: ${names[0]}`);
}

export const serverEnv = {
  get supabaseUrl() {
    return requireFirstEnv(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"]);
  },
  get supabaseAnonKey() {
    return requireFirstEnv([
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_ANON_KEY",
      "SUPABASE_PUBLISHABLE_KEY",
    ]);
  },
  get supabaseServiceRoleKey() {
    return requireFirstEnv([
      "SUPABASE_SERVICE_ROLE_KEY",
      "SUPABASE_SECRET_KEY",
    ]);
  },
  get supabaseJwtSecret() {
    return requireFirstEnv(["SUPABASE_JWT_SECRET"]);
  },
  get globalAdminEmails(): string[] {
    return (process.env.GLOBAL_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
  },
};
