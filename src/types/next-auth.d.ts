import type { DefaultSession } from "next-auth";
import type { GlobalRole } from "./database";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      globalRole: GlobalRole;
      isBanned: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    id?: string;
    globalRole?: GlobalRole;
    isBanned?: boolean;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    userId?: string;
    globalRole?: GlobalRole;
    isBanned?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    globalRole?: GlobalRole;
    isBanned?: boolean;
  }
}
