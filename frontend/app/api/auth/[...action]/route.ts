
import { NextRequest, NextResponse } from "next/server";

// =====================================================
// CONFIGURATION
// =====================================================

const DJANGO_API_URL = process.env.DJANGO_API_URL;

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE || "Ornder_access";

const REFRESH_COOKIE =
  process.env.JWT_REFRESH_COOKIE || "Ornder_refresh";

const ACCESS_MAX_AGE = 30 * 60;
const REFRESH_MAX_AGE = 14 * 24 * 60 * 60;

const isProduction = process.env.NODE_ENV === "production";

const accessCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax" as const,
  path: "/",
};

const refreshCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "strict" as const,
  path: "/api/",
};

// =====================================================
// AUTH ENDPOINT MAPPINGS
// =====================================================

const AUTH_ENDPOINTS: Record<string, string> = {
  register: "register/",
  login: "login/",
  oauth: "oauth/",
  logout: "logout/",
  refresh: "token/refresh/",
  "token/refresh": "token/refresh/",
  "token/verify": "token/verify/",
  "email/verify": "email/verify/",
  "email/resend": "email/resend/",
  "password/reset": "password/reset/",
  "password/reset/confirm": "password/reset/confirm/",
};

// =====================================================
// HELPERS
// =====================================================

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (origin) {
    try {
      return new URL(origin).origin === request.nextUrl.origin;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");

  if (referer) {
    try {
      return new URL(referer).origin === request.nextUrl.origin;
    } catch {
      return false;
    }
  }

  return false;
}

function jsonResponse(
  body: unknown,
  status = 200
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function setAuthCookies(
  response: NextResponse,
  access?: string,
  refresh?: string
) {
  if (access) {
    response.cookies.set(ACCESS_COOKIE, access, {
      ...accessCookieOptions,
      maxAge: ACCESS_MAX_AGE,
    });
  }

  if (refresh) {
    response.cookies.set(REFRESH_COOKIE, refresh, {
      ...refreshCookieOptions,
      maxAge: REFRESH_MAX_AGE,
    });
  }
}

function clearAuthCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", {
    ...accessCookieOptions,
    maxAge: 0,
    expires: new Date(0),
  });

  response.cookies.set(REFRESH_COOKIE, "", {
    ...refreshCookieOptions,
    maxAge: 0,
    expires: new Date(0),
  });
}

async function readJson(
  response: Response
): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await response.json();
    return typeof data === "object" && data !== null && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function getDjangoUrl(endpoint: string): string {
  if (!DJANGO_API_URL) {
    throw new Error("DJANGO_API_URL is not configured.");
  }

  return `${DJANGO_API_URL.replace(/\/+$/, "")}/api/auth/${endpoint}`;
}

// =====================================================
// DJANGO REQUEST
// =====================================================

async function callDjango(
  endpoint: string,
  body: Record<string, unknown>,
  accessToken?: string
): Promise<Response> {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json",
  });

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const url = getDjangoUrl(endpoint);

  return fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
  });
}

// =====================================================
// TOKEN REFRESH
// =====================================================

async function refreshDjangoTokens(
  refreshToken: string
): Promise<{
  access: string;
  refresh?: string;
} | null> {
  try {
    const response = await callDjango(
      AUTH_ENDPOINTS.refresh,
      { refresh: refreshToken }
    );

    const data = await readJson(response);

    if (
      !response.ok ||
      typeof data?.access !== "string" ||
      !data.access
    ) {
      console.error(
        "[Ornder Auth] Token refresh failed:",
        response.status,
        data?.detail || data?.code || "Invalid refresh response"
      );

      return null;
    }

    return {
      access: data.access,
      refresh:
        typeof data.refresh === "string"
          ? data.refresh
          : undefined,
    };
  } catch (error) {
    console.error(
      "[Ornder Auth] Refresh connection error:",
      error
    );

    return null;
  }
}

// =====================================================
// MAIN AUTH HANDLER
// =====================================================

async function handleAuthRequest(
  request: NextRequest,
  context: {
    params: Promise<{ action: string[] }>;
  }
) {
  if (!isSameOrigin(request)) {
    return jsonResponse(
      { detail: "Invalid request origin." },
      403
    );
  }

  if (!DJANGO_API_URL) {
    console.error(
      "[Ornder Auth] DJANGO_API_URL is missing."
    );

    return jsonResponse(
      { detail: "Authentication server is not configured." },
      500
    );
  }

  const { action } = await context.params;
  const actionPath = action.join("/");
  const djangoEndpoint = AUTH_ENDPOINTS[actionPath];

  if (!djangoEndpoint) {
    return jsonResponse(
      { detail: "Authentication endpoint not found." },
      404
    );
  }

  const accessCookie =
    request.cookies.get(ACCESS_COOKIE)?.value;

  const refreshCookie =
    request.cookies.get(REFRESH_COOKIE)?.value;

  let body: Record<string, unknown> = {};

  try {
    const incoming = await request.json();

    if (
      incoming &&
      typeof incoming === "object" &&
      !Array.isArray(incoming)
    ) {
      body = incoming;
    }
  } catch {
    body = {};
  }

  // ---------- Token Verification ----------

  if (actionPath === "token/verify") {
    if (!accessCookie) {
      return jsonResponse(
        { detail: "Authentication required." },
        401
      );
    }

    body = { token: accessCookie };
  }

  // ---------- Token Refresh ----------

  if (
    actionPath === "refresh" ||
    actionPath === "token/refresh"
  ) {
    if (!refreshCookie) {
      const response = jsonResponse(
        { detail: "Refresh token not found." },
        401
      );

      clearAuthCookies(response);
      return response;
    }

    const tokens = await refreshDjangoTokens(refreshCookie);

    if (!tokens) {
      const response = jsonResponse(
        { detail: "Session expired. Please log in again." },
        401
      );

      clearAuthCookies(response);
      return response;
    }

    const response = jsonResponse({ success: true });

    setAuthCookies(
      response,
      tokens.access,
      tokens.refresh || refreshCookie
    );

    return response;
  }

  // ---------- Logout ----------

  if (actionPath === "logout") {
    if (!accessCookie || !refreshCookie) {
      const response = jsonResponse({ success: true });
      clearAuthCookies(response);
      return response;
    }

    body = { refresh: refreshCookie };

    try {
      let logoutResponse = await callDjango(
        djangoEndpoint,
        body,
        accessCookie
      );

      if (logoutResponse.status === 401) {
        const tokens = await refreshDjangoTokens(refreshCookie);

        if (tokens) {
          logoutResponse = await callDjango(
            djangoEndpoint,
            body,
            tokens.access
          );
        }
      }

      const responseData = await readJson(logoutResponse);

      const response = logoutResponse.ok
        ? jsonResponse({ success: true })
        : jsonResponse(
            responseData,
            logoutResponse.status
          );

      clearAuthCookies(response);
      return response;
    } catch (error) {
      console.error("[Ornder Auth] Logout error:", error);

      const response = jsonResponse(
        { detail: "Unable to complete logout." },
        502
      );

      clearAuthCookies(response);
      return response;
    }
  }

  // ---------- Login, Registration and OAuth ----------

  const isLoginAction =
    actionPath === "login" ||
    actionPath === "register" ||
    actionPath === "oauth";
  const isPublicEmailAction =
    actionPath === "email/verify" ||
    actionPath === "password/reset" ||
    actionPath === "password/reset/confirm";
  const isEmailAction = isPublicEmailAction || actionPath === "email/resend";

  try {
    const djangoResponse = await callDjango(
      djangoEndpoint,
      body,
      isPublicEmailAction ? undefined : accessCookie
    );

    const data = await readJson(djangoResponse);

    if (!djangoResponse.ok) {
      console.error(
        "[Ornder Auth] Django rejected the request:",
        djangoResponse.status,
        isEmailAction ? "Email authentication request" : data
      );

      return jsonResponse(data, djangoResponse.status);
    }

    if (isLoginAction) {
      if (
        typeof data?.access !== "string" ||
        !data.access ||
        typeof data?.refresh !== "string" ||
        !data.refresh
      ) {
        console.error(
          "[Ornder Auth] Missing authentication tokens."
        );

        return jsonResponse(
          {
            detail:
              "The authentication server returned an invalid token response.",
          },
          502
        );
      }

      const {
        access,
        refresh,
        ...safeData
      } = data;

      const response = jsonResponse(safeData);

      setAuthCookies(response, access, refresh);

      return response;
    }

    if (djangoResponse.status === 204) {
      return new NextResponse(null, {
        status: 204,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const response = jsonResponse(data, djangoResponse.status);
    if (actionPath === "password/reset/confirm") {
      clearAuthCookies(response);
    }
    return response;
  } catch (error) {
    console.error(
      "[Ornder Auth] Authentication request failed:",
      isEmailAction ? "Email authentication request" : error
    );

    return jsonResponse(
      {
        detail:
          "Unable to communicate with the authentication server.",
      },
      502
    );
  }
}

// =====================================================
// HTTP METHODS
// =====================================================

export async function POST(
  request: NextRequest,
  context: {
    params: Promise<{ action: string[] }>;
  }
) {
  return handleAuthRequest(request, context);
}
