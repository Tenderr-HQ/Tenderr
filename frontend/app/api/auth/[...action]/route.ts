
import { NextRequest, NextResponse } from "next/server";

// ---------- Configuration ----------

const DJANGO_API_URL = process.env.DJANGO_API_URL;

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE || "unheard_access";

const REFRESH_COOKIE =
  process.env.JWT_REFRESH_COOKIE || "unheard_refresh";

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
  // Must cover both /api/auth/ and /api/proxy/.
  path: "/api/",
};

// Keep these mappings aligned with the existing Django URLs.
const AUTH_ENDPOINTS: Record<string, string> = {
  register: "register/",
  login: "login/",
  oauth: "oauth/",
  logout: "logout/",
  refresh: "token/refresh/",
  "token/refresh": "token/refresh/",
  "token/verify": "token/verify/",
  "email/verify": "email/verify/",
  "password/reset": "password/reset/",
  "password/reset/confirm": "password/reset/confirm/",
};

// ---------- Helpers ----------

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (origin) {
    return origin === request.nextUrl.origin;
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
  return NextResponse.json(body, { status });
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

async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function getDjangoUrl(endpoint: string): string {
  if (!DJANGO_API_URL) {
    throw new Error("DJANGO_API_URL is not configured.");
  }

  return `${DJANGO_API_URL.replace(/\/$/, "")}/api/auth/${endpoint}`;
}

// ---------- Django Request ----------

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

  console.log("[Tenderr Auth] Sending request to:", url);

  return fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
  });
}

// ---------- Refresh Helper ----------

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

    if (!response.ok || !data.access) {
      console.error(
        "[Tenderr Auth] Token refresh failed:",
        response.status,
        data.detail || data.code || "Unknown refresh error"
      );

      return null;
    }

    return {
      access: data.access,
      refresh: data.refresh,
    };
  } catch (error) {
    console.error("[Tenderr Auth] Refresh connection error:", error);
    return null;
  }
}

// ---------- Main Handler ----------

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
    console.error("[Tenderr Auth] DJANGO_API_URL is missing.");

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
      console.error("[Tenderr Auth] Logout error:", error);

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

  try {
    const djangoResponse = await callDjango(
      djangoEndpoint,
      body,
      accessCookie
    );

    const data = await readJson(djangoResponse);

    console.log(
      "[Tenderr Auth] Django response status:",
      djangoResponse.status
    );

    if (!djangoResponse.ok) {
      console.error(
        "[Tenderr Auth] Django rejected the request:",
        djangoResponse.status,
        data
      );

      return jsonResponse(data, djangoResponse.status);
    }

    if (isLoginAction) {
      if (!data.access || !data.refresh) {
        console.error(
          "[Tenderr Auth] Missing authentication tokens. Response fields:",
          Object.keys(data)
        );

        return jsonResponse(
          {
            detail:
              "The authentication server returned an invalid token response.",
          },
          502
        );
      }

      const { access, refresh, ...safeData } = data;

      const response = jsonResponse(safeData);

      setAuthCookies(response, access, refresh);

      return response;
    }

    return jsonResponse(data, djangoResponse.status);
  } catch (error) {
    console.error(
      "[Tenderr Auth] Authentication request failed:",
      error
    );

    return jsonResponse(
      {
        detail:
          "Unable to communicate with the authentication server. Check the Next.js terminal for details.",
      },
      502
    );
  }
}

// ---------- HTTP Methods ----------

export async function POST(
  request: NextRequest,
  context: {
    params: Promise<{ action: string[] }>;
  }
) {
  return handleAuthRequest(request, context);
}
