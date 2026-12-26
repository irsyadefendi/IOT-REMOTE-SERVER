/**
 * Constant-time secret verification and derived session cookie helpers using Web Crypto.
 */

const encoder = new TextEncoder();

export async function timingSafeSecretEqual(
  provided: string,
  expected: string,
): Promise<boolean> {
  if (!provided || !expected) {
    return false;
  }
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

export async function deriveSessionToken(secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode("iot-relay-session-v1"),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function extractBearerToken(request: Request): string {
  const auth = request.headers.get("Authorization") ?? "";
  if (auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

export function getCookieValue(request: Request, name: string): string {
  const cookieHeader = request.headers.get("Cookie") ?? "";
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    if (k === name) {
      return trimmed.slice(eqIdx + 1).trim();
    }
  }
  return "";
}

export const SESSION_COOKIE_NAME = "iot_session";

export async function isUiAuthorized(
  request: Request,
  uiToken: string | undefined,
): Promise<boolean> {
  if (!uiToken) {
    return false;
  }

  const bearer = extractBearerToken(request);
  if (bearer && (await timingSafeSecretEqual(bearer, uiToken))) {
    return true;
  }

  const cookieVal = getCookieValue(request, SESSION_COOKIE_NAME);
  if (cookieVal) {
    const expectedSession = await deriveSessionToken(uiToken);
    if (await timingSafeSecretEqual(cookieVal, expectedSession)) {
      return true;
    }
  }

  return false;
}

export async function isDeviceAuthorized(
  request: Request,
  deviceToken: string | undefined,
): Promise<boolean> {
  if (!deviceToken) {
    return false;
  }
  const bearer = extractBearerToken(request);
  if (!bearer) {
    return false;
  }
  return timingSafeSecretEqual(bearer, deviceToken);
}
