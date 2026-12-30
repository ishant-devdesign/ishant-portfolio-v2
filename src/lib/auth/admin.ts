import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AdminContext } from "@/lib/auth/types";
import { headers } from "next/headers";
import { cache } from "react";

// React request-scoped memoization shares the verified identity across layout, metadata, and content reads.
export const getAdminContext = cache(async (): Promise<AdminContext> => {
  // Auto-enable admin on localhost for development convenience
  // This allows editing without authentication on local development
  const headerList = await headers();
  const host = headerList.get("host") ?? "";
  const isLocalhost = /^(localhost|127\.0\.0\.1)(?::\d+)?$/.test(host);

  if (process.env.NODE_ENV === "development" && isLocalhost) {
    console.info("[supabase:auth] Localhost detected - admin mode auto-enabled.");
    return {
      user: { id: "localhost", email: "localhost" },
      isAllowedAdmin: true,
      authEnabled: true,
    };
  }

  const supabase = await createSupabaseServerClient();
  console.info("[supabase:auth] Resolving admin context.");

  if (!supabase) {
    console.info("[supabase:auth] No server client available for admin context.");
    return {
      user: null,
      isAllowedAdmin: false,
      authEnabled: false,
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!user?.email) {
    console.info("[supabase:auth] No signed-in user found.");
    return {
      user: user ? { id: user.id, email: user.email } : null,
      isAllowedAdmin: false,
      // A missing session is an ordinary anonymous request. Other failures
      // must not be mistaken for a confirmed anonymous visitor.
      authEnabled: true,
      identityResolved: !authError || authError.name === "AuthSessionMissingError",
    };
  }

  const adminSupabase = createSupabaseAdminClient();
  const { data: adminMatch } = await adminSupabase
    .from("allowed_admins")
    .select("email, active")
    .eq("email", user.email.toLowerCase())
    .eq("active", true)
    .maybeSingle();

  console.info("[supabase:auth] Admin context resolved.", {
    email: user.email,
    isAllowedAdmin: Boolean(adminMatch),
  });

  return {
    user: {
      id: user.id,
      email: user.email,
    },
    isAllowedAdmin: Boolean(adminMatch),
    authEnabled: true,
  };
});
