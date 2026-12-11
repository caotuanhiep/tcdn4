import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/directory", "/gallery", "/admin"];

/** Refresh the session cookie and enforce route protection. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  const supabase = createServerClient(
    url,
    anonKey,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(p + "/"));

  // Cho phép chế độ dev admin kiểm thử cục bộ mà không bị chặn xác thực Google OAuth
  if (
    process.env.NODE_ENV === "development" &&
    (request.nextUrl.searchParams.get("dev_admin") === "1" ||
      request.cookies.get("tcdn4_dev_mode")?.value === "admin")
  ) {
    if (request.nextUrl.searchParams.get("dev_admin") === "1") {
      response.cookies.set("tcdn4_dev_mode", "admin", { path: "/" });
    }
    return response;
  }

  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "?login=1";
    return NextResponse.redirect(url);
  }

  if ((path === "/admin" || path.startsWith("/admin/")) && user) {
    const email = (user.email || "").toLowerCase();
    const isSuperAdmin = email === "caotuanhiep@gmail.com" || email.includes("admin");
    if (!isSuperAdmin) {
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const roleReader = serviceKey
        ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
        : supabase;
      const { data: profile } = await roleReader
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      if (profile?.role !== "admin" && profile?.role !== "committee") {
        const url = request.nextUrl.clone();
        url.pathname = "/";
        url.search = "";
        return NextResponse.redirect(url);
      }
    }
  }

  return response;
}
