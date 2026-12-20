export const SESSION_COOKIE_NAME = "ds_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function getAdminPassword(): string | null {
  const configured = process.env.ADMIN_PASSWORD?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV !== "production") {
    console.warn(
      '[Auth] ADMIN_PASSWORD is not set in .env. Using dev fallback password "admin123".'
    );
    return "admin123";
  }

  console.error("[Auth] ADMIN_PASSWORD is not configured in production.");
  return null;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret) return secret;

  const pwd = process.env.ADMIN_PASSWORD?.trim() || "dev-fallback-secret";
  return `ds-ledger-session-${pwd}`;
}

async function getSigningKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(getSessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

export function verifyPassword(input: string): boolean {
  const expected = getAdminPassword();
  if (!expected) return false;

  const inputBytes = encoder.encode(input);
  const expectedBytes = encoder.encode(expected);
  return constantTimeEqual(inputBytes, expectedBytes);
}

export async function createSessionToken(): Promise<string> {
  const payload = {
    sub: "admin",
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE,
  };
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await getSigningKey();
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined
): Promise<boolean> {
  if (!token) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const key = await getSigningKey();
    const expectedSigBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(payloadB64)
    );
    const expectedSig = new Uint8Array(expectedSigBuffer);
    const providedSig = fromBase64Url(sigB64);

    if (!constantTimeEqual(expectedSig, providedSig)) {
      return false;
    }

    const decoded = JSON.parse(
      new TextDecoder().decode(fromBase64Url(payloadB64))
    ) as { sub?: string; exp?: number };

    if (decoded.sub !== "admin" || typeof decoded.exp !== "number") {
      return false;
    }

    return decoded.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
