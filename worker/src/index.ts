import {
  deriveSessionToken,
  isDeviceAuthorized,
  isUiAuthorized,
  SESSION_COOKIE_NAME,
  timingSafeSecretEqual,
} from "./auth";
import { renderDashboardHtml } from "./dashboard";
import {
  base64ToBytes,
  getServiceWorkerJs,
  getWebManifest,
  ICON_192_B64,
  ICON_512_B64,
} from "./pwa";
import { RelayHub, type DeviceSyncPayload } from "./hub";

export { RelayHub };

const MAX_JSON_BODY_BYTES = 16 * 1024;

function jsonError(message: string, status: number): Response {
  return Response.json(
    { ok: false, error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

function jsonOk(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readJsonBody<T>(request: Request): Promise<T | null> {
  const contentLength = Number(request.headers.get("Content-Length") ?? "0");
  if (contentLength > MAX_JSON_BODY_BYTES) {
    return null;
  }
  const raw = await request.text();
  if (raw.length > MAX_JSON_BODY_BYTES) {
    return null;
  }
  if (!raw.trim()) {
    return {} as T;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function getHubStub(env: Env): DurableObjectStub<RelayHub> {
  const name = env.HUB_INSTANCE_NAME || "home-main";
  return env.RELAY_HUB.getByName(name);
}

function securityHeaders(): HeadersInit {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    try {
      // Health endpoint (tanpa data sensitif)
      if (pathname === "/health" && request.method === "GET") {
        return jsonOk({ ok: true, service: "iot-relay-control", domain: "iot.zetta3dofficialstore.com" });
      }

      // PWA Manifest, Service Worker & Icons
      if (pathname === "/manifest.webmanifest" && request.method === "GET") {
        return new Response(getWebManifest(), {
          status: 200,
          headers: {
            "Content-Type": "application/manifest+json; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      }

      if (pathname === "/sw.js" && request.method === "GET") {
        return new Response(getServiceWorkerJs(), {
          status: 200,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        });
      }

      if (pathname === "/icon-192.png" && request.method === "GET") {
        return new Response(base64ToBytes(ICON_192_B64), {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }

      if (pathname === "/icon-512.png" && request.method === "GET") {
        return new Response(base64ToBytes(ICON_512_B64), {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }

      // Halaman Web Dashboard
      if (pathname === "/" && request.method === "GET") {
        return new Response(renderDashboardHtml(), {
          status: 200,
          headers: securityHeaders(),
        });
      }

      // Login / Logout Dashboard UI
      if (pathname === "/api/login" && request.method === "POST") {
        if (!env.UI_TOKEN) {
          return jsonError(
            "Password dashboard (UI_TOKEN) belum dikonfigurasi. Set lewat Cloudflare Dashboard atau: npx wrangler secret put UI_TOKEN",
            503,
          );
        }
        const body = await readJsonBody<{ password?: string; token?: string }>(request);
        const input = body && (typeof body.password === "string" ? body.password : typeof body.token === "string" ? body.token : null);
        if (input === null) {
          return jsonError("Payload tidak valid.", 400);
        }
        const valid = await timingSafeSecretEqual(input.trim(), env.UI_TOKEN);
        if (!valid) {
          console.log(
            JSON.stringify({
              message: "ui login rejected",
              path: pathname,
            }),
          );
          return jsonError("Password salah.", 401);
        }
        const sessionValue = await deriveSessionToken(env.UI_TOKEN);
        const isHttps = url.protocol === "https:";
        const cookieFlags = [
          `${SESSION_COOKIE_NAME}=${sessionValue}`,
          "HttpOnly",
          "SameSite=Strict",
          "Path=/",
          "Max-Age=2592000",
          ...(isHttps ? ["Secure"] : []),
        ].join("; ");

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": cookieFlags,
            "Cache-Control": "no-store",
          },
        });
      }

      if (pathname === "/api/logout" && request.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
            "Cache-Control": "no-store",
          },
        });
      }

      // --- Endpoint ESP32 (wajib Bearer DEVICE_TOKEN) ---
      if (pathname.startsWith("/api/device/")) {
        if (!env.DEVICE_TOKEN) {
          return jsonError(
            "DEVICE_TOKEN belum dikonfigurasi. Jalankan: npx wrangler secret put DEVICE_TOKEN",
            503,
          );
        }
        const authorized = await isDeviceAuthorized(request, env.DEVICE_TOKEN);
        if (!authorized) {
          console.log(
            JSON.stringify({
              message: "device auth failed",
              path: pathname,
            }),
          );
          return jsonError("Unauthorized device.", 401);
        }

        const stub = getHubStub(env);

        if (pathname === "/api/device/sync" && request.method === "POST") {
          const payload = await readJsonBody<DeviceSyncPayload>(request);
          if (!payload) {
            return jsonError("Payload JSON tidak valid.", 400);
          }
          const result = await stub.deviceSync(payload);
          return jsonOk(result);
        }

        if (pathname === "/api/device/ack" && request.method === "POST") {
          const payload = await readJsonBody<{ ids?: string[] }>(request);
          if (!payload || !Array.isArray(payload.ids)) {
            return jsonError("Field 'ids' harus berupa array.", 400);
          }
          const result = await stub.deviceAck(payload.ids);
          return jsonOk(result);
        }

        return jsonError("Endpoint device tidak ditemukan.", 404);
      }

      // --- Endpoint Dashboard UI (wajib UI_TOKEN cookie atau Bearer) ---
      if (pathname.startsWith("/api/")) {
        if (!env.UI_TOKEN) {
          return jsonError(
            "UI_TOKEN belum dikonfigurasi. Jalankan: npx wrangler secret put UI_TOKEN",
            503,
          );
        }
        const authorized = await isUiAuthorized(request, env.UI_TOKEN);
        if (!authorized) {
          return jsonError("Unauthorized.", 401);
        }

        const stub = getHubStub(env);
        const actor = request.headers.get("Cf-Access-Authenticated-User-Email") || "ui";

        if (pathname === "/api/state" && request.method === "GET") {
          const state = await stub.getState();
          return jsonOk(state);
        }

        if (pathname === "/api/relay" && request.method === "POST") {
          const body = await readJsonBody<{
            relayId?: string;
            action?: string;
            state?: boolean;
            force?: boolean;
          }>(request);
          if (!body || typeof body.relayId !== "string") {
            return jsonError("Field 'relayId' wajib diisi.", 400);
          }

          if (body.action === "set") {
            if (typeof body.state !== "boolean") {
              return jsonError("Field 'state' harus boolean.", 400);
            }
            const res = await stub.setLatchRelay(body.relayId, body.state, actor);
            if (!res.ok) return jsonError(res.error, 400);
            console.log(
              JSON.stringify({
                message: "relay set",
                relayId: body.relayId,
                state: body.state,
                actor,
              }),
            );
            return jsonOk(res);
          }

          if (body.action === "pulse") {
            const force = body.force === true;
            const res = await stub.triggerPulse(body.relayId, force, actor);
            if (!res.ok) return jsonError(res.error, 400);
            console.log(
              JSON.stringify({
                message: "relay pulse",
                relayId: body.relayId,
                force,
                actor,
              }),
            );
            return jsonOk(res);
          }

          return jsonError("Field 'action' harus 'set' atau 'pulse'.", 400);
        }

        if (pathname === "/api/boot" && request.method === "POST") {
          const body = await readJsonBody<{ server?: string }>(request);
          if (!body || typeof body.server !== "string") {
            return jsonError("Field 'server' wajib diisi.", 400);
          }
          const res = await stub.startBootSequence(body.server, actor);
          if (!res.ok) return jsonError(res.error, 400);
          console.log(
            JSON.stringify({
              message: "auto boot started",
              server: body.server,
              actor,
            }),
          );
          return jsonOk(res);
        }

        if (pathname === "/api/devices/add" && request.method === "POST") {
          const body = await readJsonBody<{ label?: string; gpioPin?: number }>(
            request,
          );
          if (!body || typeof body.label !== "string") {
            return jsonError("Field 'label' wajib diisi.", 400);
          }
          const res = await stub.addElectronicDevice(
            body.label,
            typeof body.gpioPin === "number" ? body.gpioPin : undefined,
            actor,
          );
          if (!res.ok) return jsonError(res.error, 400);
          console.log(
            JSON.stringify({
              message: "electronic device added",
              id: res.device.id,
              gpioPin: res.device.gpioPin,
              actor,
            }),
          );
          return jsonOk(res);
        }

        if (pathname === "/api/devices/delete" && request.method === "POST") {
          const body = await readJsonBody<{ relayId?: string }>(request);
          if (!body || typeof body.relayId !== "string") {
            return jsonError("Field 'relayId' wajib diisi.", 400);
          }
          const res = await stub.deleteElectronicDevice(body.relayId, actor);
          if (!res.ok) return jsonError(res.error, 400);
          console.log(
            JSON.stringify({
              message: "electronic device deleted",
              relayId: body.relayId,
              actor,
            }),
          );
          return jsonOk(res);
        }

        if (pathname === "/api/rename" && request.method === "POST") {
          const body = await readJsonBody<{ relayId?: string; label?: string }>(
            request,
          );
          if (
            !body ||
            typeof body.relayId !== "string" ||
            typeof body.label !== "string"
          ) {
            return jsonError("Field 'relayId' dan 'label' wajib diisi.", 400);
          }
          const res = await stub.updateLabel(body.relayId, body.label);
          if (!res.ok) return jsonError(res.error, 400);
          return jsonOk(res);
        }

        return jsonError("Endpoint tidak ditemukan.", 404);
      }

      return jsonError("Not Found", 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        JSON.stringify({
          message: "unhandled worker error",
          path: pathname,
          error: message,
        }),
      );
      return jsonError("Internal server error.", 500);
    }
  },
} satisfies ExportedHandler<Env>;
