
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

type TokenResponse = {
  access?: string;
  refresh?: string;
};

type RefreshResult =
  | { status: "success"; tokens: TokenResponse }
  | { status: "invalid" }
  | { status: "unavailable" };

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
        ...(status >= 500 ? { "X-Ornder-Error-Origin": "proxy" } : {}),
      },
    }
  );

  if (tokens) {
    setAuthCookies(response, tokens);
  }

  return response;
}

function sessionExpiredResponse(): NextResponse {
  const response = NextResponse.json(
    { detail: "Session expired. Please log in again." },
    {
      status: 401,
      headers: {
        "Cache-Control": "no-store",
        "X-Auth-Session-Expired": "true",
      },
    }
  );

  clearAuthCookies(response);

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
): Promise<RefreshResult> {
  if (!DJANGO_API_URL) {
    console.error(
      "[Ornder Proxy] DJANGO_API_URL is missing."
    );

    return { status: "unavailable" };
  }

  const refreshUrl =
    `${DJANGO_API_URL.replace(/\/+$/, "")}/api/auth/token/refresh/`;

  try {
    const response = await fetch(refreshUrl, {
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
    });

    const responseText = await response.text();

    let responseData: unknown = null;

    try {
      responseData = responseText
        ? JSON.parse(responseText)
        : null;
    } catch {
      responseData = responseText;
    }

    if (!response.ok) {
      console.error(
        "[Ornder Proxy] Refresh request rejected:",
        {
          status: response.status,
          statusText: response.statusText,
        }
      );

      if (
        response.status === 400 ||
        response.status === 401
      ) {
        return { status: "invalid" };
      }

      return { status: "unavailable" };
    }

    if (
      !responseData ||
      typeof responseData !== "object"
    ) {
      console.error(
        "[Ornder Proxy] Invalid refresh response."
      );

      return { status: "unavailable" };
    }

    const tokens = responseData as TokenResponse;

    if (
      typeof tokens.access !== "string" ||
      !tokens.access
    ) {
      console.error(
        "[Ornder Proxy] Refresh response has no access token."
      );

      return { status: "unavailable" };
    }

    console.info(
      "[Ornder Proxy] Token refreshed successfully."
    );

    return {
      status: "success",
      tokens,
    };
  } catch {
    console.error("[Ornder Proxy] Token refresh request failed.");

    return { status: "unavailable" };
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
    console.error(
      "[Ornder Proxy] DJANGO_API_URL is missing."
    );

    return errorResponse(
      "API server is not configured.",
      500
    );
  }

  const method = request.method.toUpperCase();
  const isReadOnly = ["GET", "HEAD"].includes(method);

  // ---------- Origin validation ----------

  if (!isReadOnly && !isSameOrigin(request)) {
    return errorResponse(
      "Invalid request origin.",
      403
    );
  }

  // ---------- Resolve API path ----------

  const { path } = await context.params;

  const apiPath = path
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  if (!apiPath || apiPath.split("/")[0] === "auth") {
    return errorResponse(
      "API endpoint not found.",
      404
    );
  }

  const normalizedApiPath = apiPath.replace(/\/+$/, "");

  const djangoUrl =
    `${DJANGO_API_URL.replace(/\/+$/, "")}/api/${normalizedApiPath}/` +
    request.nextUrl.search;

  // ---------- Read cookies ----------

  let accessToken =
    request.cookies.get(ACCESS_COOKIE)?.value;

  let currentRefreshToken =
    request.cookies.get(REFRESH_COOKIE)?.value;

  let updatedTokens: TokenResponse | null = null;

  // ---------- Refresh if access token is missing ----------

  if (!accessToken && currentRefreshToken) {
    const result = await refreshAccessToken(
      currentRefreshToken
    );

    if (result.status === "invalid") {
      return sessionExpiredResponse();
    }

    if (result.status === "unavailable") {
      return errorResponse(
        "Unable to refresh your session. Please try again.",
        503
      );
    }

    updatedTokens = result.tokens;
    accessToken = result.tokens.access;

    currentRefreshToken =
      result.tokens.refresh || currentRefreshToken;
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
      requestHeaders.set(
        "Authorization",
        `Bearer ${token}`
      );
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
  } catch {
    console.error("[Ornder Proxy] API request failed.", { method });

    return errorResponse(
      "Unable to reach the API server.",
      502,
      updatedTokens
    );
  }

  // =====================================================
  // AUTOMATIC TOKEN REFRESH AND RETRY
  // =====================================================

  if (
    djangoResponse.status === 401 &&
    currentRefreshToken
  ) {
    const result = await refreshAccessToken(
      currentRefreshToken
    );

    if (result.status === "invalid") {
      return sessionExpiredResponse();
    }

    if (result.status === "unavailable") {
      return errorResponse(
        "Unable to refresh your session. Please try again.",
        503,
        updatedTokens
      );
    }

    updatedTokens = result.tokens;

    currentRefreshToken =
      result.tokens.refresh || currentRefreshToken;

    try {
      djangoResponse = await sendRequest(
        result.tokens.access
      );
    } catch {
      console.error("[Ornder Proxy] API request retry failed.", { method });

      return errorResponse(
        "Unable to reach the API server.",
        502,
        updatedTokens
      );
    }
  }

  // =====================================================
  // RETURN DJANGO RESPONSE
  // =====================================================

  const responseHeaders =
    copyResponseHeaders(djangoResponse);

  const hasNoBody =
    method === "HEAD" ||
    djangoResponse.status === 204 ||
    djangoResponse.status === 304;

  let responseBody: ArrayBuffer | null = null;
  if (!hasNoBody) {
    try {
      responseBody = await djangoResponse.arrayBuffer();
    } catch {
      console.error("[Ornder Proxy] Unable to read upstream response.", {
        method,
        status: djangoResponse.status,
      });
      return errorResponse("Unable to read the API server response.", 502, updatedTokens);
    }
  }

  if (djangoResponse.status >= 500) {
    responseHeaders.set("X-Ornder-Error-Origin", "upstream");
    console.error("[Ornder Proxy] Upstream returned a server error.", {
      method,
      status: djangoResponse.status,
    });
  }

  const response = new NextResponse(responseBody, {
    status: djangoResponse.status,
    headers: responseHeaders,
  });

  // Save new access and rotated refresh tokens.

  if (updatedTokens) {
    setAuthCookies(response, {
      access: updatedTokens.access,
      refresh:
        updatedTokens.refresh || currentRefreshToken,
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