import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { pushSubscriptions } from "../../../db/schema";
import { getAccessUser } from "../../cloudflare-access";

async function authenticate(request: Request) {
  try {
    const user = await getAccessUser(request);
    if (!user) return { response: Response.json({ error: "ログインが必要です。" }, { status: 401 }) };
    return { userId: user.userId };
  } catch (error) {
    console.error(JSON.stringify({ message: "push subscription authentication failed", error: error instanceof Error ? error.message : String(error) }));
    return { response: Response.json({ error: "認証情報を検証できませんでした。" }, { status: 403 }) };
  }
}

function validEndpoint(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname !== "localhost" && !url.hostname.endsWith(".local");
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;
  const rows = await getDb().select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, auth.userId)).limit(1);
  return Response.json(
    { publicKey: env.VAPID_PUBLIC_KEY, subscribed: rows.length > 0 },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;
  if (Number(request.headers.get("content-length") || 0) > 16_384) return Response.json({ error: "購読情報が大きすぎます。" }, { status: 413 });

  try {
    const payload = await request.json() as { endpoint?: unknown; expirationTime?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    const endpoint = typeof payload.endpoint === "string" ? payload.endpoint.trim() : "";
    const p256dh = typeof payload.keys?.p256dh === "string" ? payload.keys.p256dh.trim() : "";
    const authKey = typeof payload.keys?.auth === "string" ? payload.keys.auth.trim() : "";
    if (!validEndpoint(endpoint) || endpoint.length > 2048 || !p256dh || p256dh.length > 512 || !authKey || authKey.length > 512) {
      return Response.json({ error: "Push購読情報が正しくありません。" }, { status: 400 });
    }

    const now = new Date();
    const row = { id: crypto.randomUUID(), userId: auth.userId, endpoint, p256dh, auth: authKey, createdAt: now, updatedAt: now, lastSuccessAt: null };
    await getDb().insert(pushSubscriptions).values(row).onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId: auth.userId, p256dh, auth: authKey, updatedAt: now },
    });
    return Response.json({ subscribed: true }, { status: 201 });
  } catch (error) {
    console.error(JSON.stringify({ message: "push subscription save failed", error: error instanceof Error ? error.message : String(error) }));
    return Response.json({ error: "通知端末を登録できませんでした。" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticate(request);
  if (auth.response || !auth.userId) return auth.response;
  try {
    const endpoint = new URL(request.url).searchParams.get("endpoint");
    if (endpoint) {
      await getDb().delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, auth.userId), eq(pushSubscriptions.endpoint, endpoint)));
    } else {
      await getDb().delete(pushSubscriptions).where(eq(pushSubscriptions.userId, auth.userId));
    }
    return Response.json({ subscribed: false });
  } catch (error) {
    console.error(JSON.stringify({ message: "push subscription delete failed", error: error instanceof Error ? error.message : String(error) }));
    return Response.json({ error: "通知端末を解除できませんでした。" }, { status: 500 });
  }
}
