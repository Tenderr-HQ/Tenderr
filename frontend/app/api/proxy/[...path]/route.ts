
import { NextRequest, NextResponse } from "next/server";

// =====================================================
// CONFIGURATION
// =====================================================

const DJANGO_API_URL = process.env.DJANGO_API_URL;

const ACCESS_COOKIE =
  process.env.JWT_ACCESS_COOKIE ||
  process.env.NEXT_PUBLIC_JWT_COOKIE ||
  "access_token";

const REFRESH_COOKIE =
  process.env.JWT_REFRESH_COOKIE ||
  process.env.NEXT_PUBLIC_REFRESH_COOKIE ||
  "refresh_token";

const ACCESS_MAX_AGE = 30 * 60;
const REFRESH_MAX_AGE = 14 * 24 * 60 * 60;

type TokenResponse = {
  access?: string;
  refresh?: string;
};

// =====================================================
// COOKIE HELPERS
// =====================================================

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

function clearAuthCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", {
    ...cookieOptions(0),
    expires: new Date(0),
  });

  response.cookies.set(REFRESH_COOKIE, "", {
    ...cookieOptions(0),
    expires: new Date(0),
  });
}

function setAuthCookies(
  response: NextResponse,
  tokens: TokenResponse
) {
  if (tokens.access) {
    response.cookies.set(
      ACCESS_COOKIE,
      tokens.access,
      cookieOptions(ACCESS_MAX_AGE)
    );
  }

  if (tokens.refresh) {
    response.cookies.set(
      REFRESH_COOKIE,
      tokens.refresh,
      cookieOptions(REFRESH_MAX_AGE)
    );
  }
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
  } catch {
    return null;
  }
}

// =====================================================
// REQUEST HEADERS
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

  // Do not forward browser Origin or Referer.
  // This is a server-to-server request, not a browser CORS request.

  return headers;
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

function copyResponseHeaders(
  djangoResponse: Response
): Headers {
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
// MAIN PROXY HANDLER
// =====================================================

async function handleProxy(
  request: NextRequest,
  context: {
    params: Promise<{ path: string[] }>;
  }
) {
  // ---------- Check backend configuration ----------

  if (!DJANGO_API_URL) {
    return errorResponse(
      "API server is not configured.",
      500
    );
  }

  const method = request.method.toUpperCase();

  const isReadOnly = ["GET", "HEAD"].includes(method);

  // ---------- Validate request origin ----------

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

  // Authentication endpoints must use /api/auth/*.
  if (!apiPath || apiPath.split("/")[0] === "auth") {
    return errorResponse(
      "API endpoint not found.",
      404
    );
  }

  const djangoUrl =
    `${DJANGO_API_URL.replace(/\/$/, "")}/api/${apiPath}` +
    request.nextUrl.search;

  // ---------- Read authentication cookies ----------

  const refreshToken = request.cookies.get(
    REFRESH_COOKIE
  )?.value;

  let accessToken = request.cookies.get(
    ACCESS_COOKIE
  )?.value;

  let updatedTokens: TokenResponse | null = null;

  // ---------- Refresh before request if access is missing ----------

  if (!accessToken && refreshToken) {
    updatedTokens = await refreshAccessToken(refreshToken);

    if (!updatedTokens) {
      const response = errorResponse(
        "Session expired. Please log in again.",
        401
      );

      clearAuthCookies(response);

      return response;
    }

    accessToken = updatedTokens.access;
  }

  // ---------- Prepare request ----------

  const headers = getForwardHeaders(request);

  // Buffer the body once so it can be reused for a retry.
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
    return errorResponse(
      "Unable to reach the API server.",
      502,
      updatedTokens
    );
  }

  // =====================================================
  // AUTOMATIC TOKEN REFRESH AND RETRY
  // =====================================================

  if (djangoResponse.status === 401 && refreshToken) {
    const refreshedTokens = await refreshAccessToken(
      refreshToken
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

    // Retry the original request with the new access token.
    try {
      djangoResponse = await sendRequest(
        refreshedTokens.access
      );
    } catch {
      return errorResponse(
        "Unable to reach the API server.",
        502,
        updatedTokens
      );
    }

    // A second 401 means the refreshed session was rejected.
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

  const responseHeaders = copyResponseHeaders(
    djangoResponse
  );

  // HEAD, 204 and 304 responses must not contain a body.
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
      refresh: updatedTokens.refresh || refreshToken,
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