
import { NextRequest, NextResponse } from "next/server";

// =====================================================
// CONFIGURATION
// =====================================================

const DJANGO_API_URL = process.env.DJANGO_API_URL;

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE || "unheard_access";

const REFRESH_COOKIE =
  process.env.JWT_REFRESH_COOKIE || "unheard_refresh";

const ACCESS_MAX_AGE = 30 * 60;
const REFRESH_MAX_AGE = 14 * 24 * 60 * 60;

const isProduction = process.env.NODE_ENV === "production";

type TokenResponse = {
  access?: string;
  refresh?: string;
};

// =====================================================
// COOKIE HELPERS
// =====================================================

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

function setAuthCookies(
  response: NextResponse,
  tokens: TokenResponse
) {
  if (tokens.access) {
    response.cookies.set(ACCESS_COOKIE, tokens.access, {
      ...accessCookieOptions,
      maxAge: ACCESS_MAX_AGE,
    });
  }

  if (tokens.refresh) {
    response.cookies.set(REFRESH_COOKIE, tokens.refresh, {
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

// =====================================================
// SECURITY HELPERS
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

// =====================================================
// RESPONSE HELPERS
// =====================================================

function errorResponse(
  message: string,
  status: number,
  tokens?: TokenResponse | null
): NextResponse {
  const response = NextResponse.json(
    { detail: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );

  if (tokens) {
    setAuthCookies(response, tokens);
  }

  return response;
}

function copyResponseHeaders(djangoResponse: Response): Headers {
  const headers = new Headers();

  const allowedHeaders = [
    "content-type",
    "content-disposition",
    "etag",
    "last-modified",
  ];

  for (const name of allowedHeaders) {
    const value = djangoResponse.headers.get(name);

    if (value) {
      headers.set(name, value);
    }
  }

  headers.set("Cache-Control", "no-store");

  return headers;
}

// =====================================================
// TOKEN REFRESH
// =====================================================

async function refreshAccessToken(
  refreshToken: string
): Promise<TokenResponse | null> {
  if (!DJANGO_API_URL) {
    return null;
  }

  try {
    const response = await fetch(
      `${DJANGO_API_URL.replace(/\/$/, "")}/api/auth/token/refresh/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          refresh: refreshToken,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      }
    );

    if (!response.ok) {
      return null;
    }

    const data: unknown = await response.json();

    if (!data || typeof data !== "object") {
      return null;
    }

    const tokens = data as TokenResponse;

    if (
      typeof tokens.access !== "string" ||
      !tokens.access
    ) {
      return null;
    }

    return tokens;
  } catch (error) {
    console.error("[Tenderr Proxy] Token refresh failed:", error);
    return null;
  }
}

// =====================================================
// REQUEST HELPERS
// =====================================================

function getForwardHeaders(request: NextRequest): Headers {
  const headers = new Headers();

  const allowedHeaders = [
    "accept",
    "content-type",
    "x-csrftoken",
    "x-requested-with",
  ];

  for (const name of allowedHeaders) {
    const value = request.headers.get(name);

    if (value) {
      headers.set(name, value);
    }
  }

  headers.set(
    "Accept",
    headers.get("Accept") || "application/json"
  );

  return headers;
}

// =====================================================
// MAIN PROXY HANDLER
// =====================================================

async function handleProxy(
  request: NextRequest,
  context: {
    params: Promise<{ path: string[] }>;
  }
) {
  // ---------- Backend configuration ----------

  if (!DJANGO_API_URL) {
    return errorResponse("API server is not configured.", 500);
  }

  const method = request.method.toUpperCase();
  const isReadOnly = ["GET", "HEAD"].includes(method);

  // ---------- Origin validation ----------

  if (!isReadOnly && !isSameOrigin(request)) {
    return errorResponse("Invalid request origin.", 403);
  }

  // ---------- Resolve API path ----------

  const { path } = await context.params;

  const apiPath = path
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  if (!apiPath || apiPath.split("/")[0] === "auth") {
    return errorResponse("API endpoint not found.", 404);
  }

  const normalizedApiPath = apiPath.replace(/\/+$/, "");

  const djangoUrl =
    `${DJANGO_API_URL.replace(/\/$/, "")}/api/${normalizedApiPath}/` +
    request.nextUrl.search;

  // ---------- Read cookies ----------

  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  let currentRefreshToken = request.cookies.get(REFRESH_COOKIE)?.value;

  let updatedTokens: TokenResponse | null = null;

  // ---------- Refresh if access token is missing ----------

  if (!accessToken && currentRefreshToken) {
    const tokens = await refreshAccessToken(currentRefreshToken);

    if (!tokens) {
      const response = errorResponse(
        "Session expired. Please log in again.",
        401
      );

      clearAuthCookies(response);
      return response;
    }

    updatedTokens = tokens;
    accessToken = tokens.access;

    // Important: use the rotated refresh token for any later retry.
    currentRefreshToken = tokens.refresh || currentRefreshToken;
  }

  // ---------- Prepare request ----------

  const headers = getForwardHeaders(request);

  let body: ArrayBuffer | undefined;

  if (!isReadOnly) {
    body = await request.arrayBuffer();
  }

  const sendRequest = (token?: string) => {
    const requestHeaders = new Headers(headers);

    if (token) {
      requestHeaders.set("Authorization", `Bearer ${token}`);
    } else {
      requestHeaders.delete("Authorization");
    }

    return fetch(djangoUrl, {
      method,
      headers: requestHeaders,
      body: isReadOnly ? undefined : body,
      cache: "no-store",
      redirect: "manual",
    });
  };

  // ---------- Send original request ----------

  let djangoResponse: Response;

  try {
    djangoResponse = await sendRequest(accessToken);
  } catch (error) {
    console.error("[Tenderr Proxy] API request failed:", error);

    return errorResponse(
      "Unable to reach the API server.",
      502,
      updatedTokens
    );
  }

  // =====================================================
  // AUTOMATIC TOKEN REFRESH AND RETRY
  // =====================================================

  if (djangoResponse.status === 401 && currentRefreshToken) {
    const refreshedTokens = await refreshAccessToken(
      currentRefreshToken
    );

    if (!refreshedTokens) {
      const response = errorResponse(
        "Session expired. Please log in again.",
        401
      );

      clearAuthCookies(response);
      return response;
    }

    updatedTokens = refreshedTokens;

    // Update the refresh token before retrying.
    currentRefreshToken =
      refreshedTokens.refresh || currentRefreshToken;

    try {
      djangoResponse = await sendRequest(refreshedTokens.access);
    } catch (error) {
      console.error("[Tenderr Proxy] Retry failed:", error);

      return errorResponse(
        "Unable to reach the API server.",
        502,
        updatedTokens
      );
    }

    // A second 401 means the session is no longer valid.
    if (djangoResponse.status === 401) {
      const response = new NextResponse(
        await djangoResponse.arrayBuffer(),
        {
          status: 401,
          headers: {
            "Content-Type":
              djangoResponse.headers.get("content-type") ||
              "application/json",
            "Cache-Control": "no-store",
          },
        }
      );

      clearAuthCookies(response);
      return response;
    }
  }

  // =====================================================
  // RETURN DJANGO RESPONSE
  // =====================================================

  const responseHeaders = copyResponseHeaders(djangoResponse);

  const hasNoBody =
    method === "HEAD" ||
    djangoResponse.status === 204 ||
    djangoResponse.status === 304;

  const responseBody = hasNoBody
    ? null
    : await djangoResponse.arrayBuffer();

  const response = new NextResponse(responseBody, {
    status: djangoResponse.status,
    headers: responseHeaders,
  });

  // Save new access and rotated refresh tokens.
  if (updatedTokens) {
    setAuthCookies(response, {
      access: updatedTokens.access,
      refresh: updatedTokens.refresh || currentRefreshToken,
    });
  }

  return response;
}

// =====================================================
// HTTP METHODS
// =====================================================

export {
  handleProxy as GET,
  handleProxy as HEAD,
  handleProxy as POST,
  handleProxy as PUT,
  handleProxy as PATCH,
  handleProxy as DELETE,
};