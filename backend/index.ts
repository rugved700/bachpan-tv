import { Hono } from "hono";
import type { Context } from "hono";
import { cors } from "hono/cors";
import { Pool } from "pg";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { attachDatabasePool } from "@neon/functions";

const BUCKET_NAME = "videos";
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500 MB (direct presigned PUT to Neon Object Storage)
const MAX_PROXY_UPLOAD_BYTES = 9 * 1024 * 1024; // 9 MB fallback for legacy POST /admin/upload
const ALLOWED_ERAS = new Set(["2010s", "1990s"]);
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/ogg": "ogg",
  "video/quicktime": "mov",
};

// Module-scope Postgres pool (reused across warm requests)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

// S3-compatible Neon Object Storage client (path-style required).
// Disable automatic CRC32 checksum headers on presigned browser PUT URLs.
const s3 = new S3Client({
  forcePathStyle: true,
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

// Lazy JWKS verifier for Neon Managed Auth
let jwksCache: ReturnType<typeof createRemoteJWKSet> | null = null;
function getJwks() {
  if (!jwksCache) {
    const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
    if (!jwksUrl) {
      throw new Error("NEON_AUTH_JWKS_URL is not configured");
    }
    jwksCache = createRemoteJWKSet(new URL(jwksUrl));
  }
  return jwksCache;
}

function getAuthIssuer(): string {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    throw new Error("NEON_AUTH_BASE_URL is not configured");
  }
  return new URL(baseUrl).origin;
}

// Run schema DDL once per isolate
let schemaPromise: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS channels (
          id BIGSERIAL PRIMARY KEY,
          era TEXT NOT NULL CHECK (era IN ('2010s', '1990s')),
          channel_number INTEGER NOT NULL CHECK (channel_number > 0 AND channel_number <= 99),
          name TEXT NOT NULL,
          network TEXT NOT NULL DEFAULT '',
          schedule TEXT NOT NULL DEFAULT '',
          video_url TEXT,
          storage_key TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (era, channel_number)
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS admin_users (
          user_id TEXT PRIMARY KEY,
          email TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

type ChannelRow = {
  id: string;
  era: "2010s" | "1990s";
  channel_number: number;
  name: string;
  network: string;
  schedule: string;
  video_url: string | null;
  storage_key: string | null;
  created_at: string;
  updated_at: string;
};

function formatChannel(row: ChannelRow) {
  return {
    id: String(row.id),
    era: row.era,
    number: Number(row.channel_number),
    name: row.name,
    network: row.network || "",
    schedule: row.schedule || "",
    video: row.video_url || null,
    storageKey: row.storage_key || null,
    thumbnail: null,
    introAudio: null,
    playback: { loop: true },
    updatedAt: row.updated_at,
  };
}

function slugifyTitle(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "channel-video";
}

async function resolveUniqueStorageKey(
  era: string,
  baseSlug: string,
  ext: string
): Promise<string> {
  let candidate = `channels/${era}/${baseSlug}.${ext}`;
  let suffix = 2;
  while (suffix <= 200) {
    const res = await pool.query(
      "SELECT 1 FROM channels WHERE storage_key = $1 LIMIT 1",
      [candidate]
    );
    if ((res.rowCount ?? 0) === 0) {
      return candidate;
    }
    candidate = `channels/${era}/${baseSlug}-${suffix}.${ext}`;
    suffix += 1;
  }
  return `channels/${era}/${baseSlug}-${Date.now()}.${ext}`;
}

function isValidVideoUrl(value: string): boolean {
  if (value.startsWith("/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function deleteStoredObject(key: string | null | undefined) {
  if (!key) return;
  try {
    await s3.send(
      new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
      })
    );
  } catch (err) {
    console.error("Failed to delete S3 object:", key, err);
  }
}

type VerifiedUser = {
  userId: string;
  email: string;
};

async function verifyBearerToken(req: Request): Promise<VerifiedUser | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getJwks(), {
      issuer: getAuthIssuer(),
    });
    if (typeof payload.sub !== "string" || !payload.sub) {
      return null;
    }
    const email = typeof payload.email === "string" ? payload.email : "";
    return { userId: payload.sub, email };
  } catch {
    return null;
  }
}

async function isAdminUser(userId: string): Promise<boolean> {
  const res = await pool.query(
    "SELECT 1 FROM admin_users WHERE user_id = $1 LIMIT 1",
    [userId]
  );
  return (res.rowCount ?? 0) > 0;
}

const app = new Hono();

// Built-in Hono CORS middleware ensures EVERY response (including 401/403/500)
// carries Access-Control-Allow-Origin headers.
app.use(
  "*",
  cors({
    origin: (origin) => origin || "*",
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Authorization",
      "Content-Type",
      "X-File-Name",
      "X-Channel-Era",
      "X-Channel-Title",
    ],
    maxAge: 86400,
  })
);

// Public health check
app.get("/health", (c) => c.json({ ok: true }));

// Public channel listing for the TV
app.get("/channels", async (c) => {
  try {
    await ensureSchema();
    const res = await pool.query<ChannelRow>(
      `SELECT id, era, channel_number, name, network, schedule, video_url, storage_key, created_at, updated_at
       FROM channels
       ORDER BY era DESC, channel_number ASC, id ASC`
    );
    const grouped: Record<"2010s" | "1990s", ReturnType<typeof formatChannel>[]> = {
      "2010s": [],
      "1990s": [],
    };
    for (const row of res.rows) {
      if (row.era === "2010s" || row.era === "1990s") {
        grouped[row.era].push(formatChannel(row));
      }
    }
    return c.json(grouped);
  } catch (err) {
    console.error("GET /channels failed:", err);
    return c.json({ error: "Failed to load channels." }, 500);
  }
});

// Public status: whether initial admin account has been claimed
app.get("/admin/status", async (c) => {
  try {
    await ensureSchema();
    const res = await pool.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM admin_users"
    );
    const count = parseInt(res.rows[0]?.cnt || "0", 10);
    return c.json({ hasAdmin: count > 0 });
  } catch (err) {
    console.error("GET /admin/status failed:", err);
    return c.json({ error: "Failed to check admin status." }, 500);
  }
});

// Authenticated user status
app.get("/admin/me", async (c) => {
  await ensureSchema();
  const user = await verifyBearerToken(c.req.raw);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const [adminCheck, countRes] = await Promise.all([
    isAdminUser(user.userId),
    pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM admin_users"),
  ]);
  const hasAdmin = parseInt(countRes.rows[0]?.cnt || "0", 10) > 0;
  return c.json({
    userId: user.userId,
    email: user.email,
    isAdmin: adminCheck,
    hasAdmin,
  });
});

// Atomic first-admin claim (only works when zero admins exist)
app.post("/admin/claim", async (c) => {
  await ensureSchema();
  const user = await verifyBearerToken(c.req.raw);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize claim attempts
    await client.query("LOCK TABLE admin_users IN EXCLUSIVE MODE");
    const countRes = await client.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM admin_users"
    );
    const count = parseInt(countRes.rows[0]?.cnt || "0", 10);

    if (count > 0) {
      const existing = await client.query(
        "SELECT 1 FROM admin_users WHERE user_id = $1 LIMIT 1",
        [user.userId]
      );
      await client.query("COMMIT");
      if ((existing.rowCount ?? 0) > 0) {
        return c.json({ isAdmin: true, userId: user.userId, email: user.email });
      }
      return c.json(
        { error: "An admin account is already configured for Bachpan.tv." },
        403
      );
    }

    await client.query(
      "INSERT INTO admin_users (user_id, email) VALUES ($1, $2)",
      [user.userId, user.email]
    );
    await client.query("COMMIT");
    return c.json({ isAdmin: true, userId: user.userId, email: user.email }, 201);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /admin/claim failed:", err);
    return c.json({ error: "Failed to claim admin role." }, 500);
  } finally {
    client.release();
  }
});

function resolveVideoMimeType(rawType: string, fileName: string): string {
  const cleaned = rawType.split(";")[0].trim().toLowerCase();
  if (ALLOWED_MIME_TO_EXT[cleaned]) return cleaned;
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith(".mp4")) return "video/mp4";
  if (lowerName.endsWith(".webm")) return "video/webm";
  if (lowerName.endsWith(".ogg")) return "video/ogg";
  if (lowerName.endsWith(".mov")) return "video/quicktime";
  return "";
}

// Admin guard helper for mutation routes — returns c.json() so CORS headers stay intact
async function requireAdmin(c: Context): Promise<VerifiedUser | Response> {
  await ensureSchema();
  const user = await verifyBearerToken(c.req.raw);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const ok = await isAdminUser(user.userId);
  if (!ok) {
    return c.json({ error: "Forbidden: admin access required." }, 403);
  }
  return user;
}

// Mint a presigned PUT URL so browsers upload videos of any size (up to 500 MB)
// directly to Neon Object Storage, bypassing the Function request body limit.
app.post("/admin/upload-url", async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  try {
    const body = (await c.req.json()) as Record<string, unknown>;
    const rawEra = String(body.era || "2010s").trim();
    const era = ALLOWED_ERAS.has(rawEra) ? rawEra : "2010s";
    const rawTitle = String(body.title || "").trim();
    const fileName = String(body.fileName || "video.mp4").trim();
    const rawType = String(body.contentType || "");
    const size = Number(body.size || 0);

    if (size <= 0) {
      return c.json({ error: "Selected video file is empty." }, 400);
    }
    if (size > MAX_UPLOAD_BYTES) {
      return c.json(
        { error: "Video file exceeds the 500 MB upload limit." },
        413
      );
    }

    const mimeType = resolveVideoMimeType(rawType, fileName);
    const ext = ALLOWED_MIME_TO_EXT[mimeType];
    if (!ext) {
      return c.json(
        { error: "Unsupported format. Upload .mp4, .webm, .ogg, or .mov video." },
        400
      );
    }

    const fallbackStem = fileName.replace(/\.[^.]+$/, "");
    const baseSlug = slugifyTitle(rawTitle || fallbackStem);
    const storageKey = await resolveUniqueStorageKey(era, baseSlug, ext);

    const endpoint = (process.env.AWS_ENDPOINT_URL_S3 || "").replace(/\/+$/, "");
    if (!endpoint) {
      return c.json({ error: "Storage endpoint is not configured." }, 500);
    }

    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: storageKey,
      ContentType: mimeType,
      CacheControl: "public, max-age=3600, must-revalidate",
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });
    const videoUrl = `${endpoint}/${BUCKET_NAME}/${storageKey}`;

    return c.json({ uploadUrl, storageKey, videoUrl, contentType: mimeType });
  } catch (err) {
    console.error("POST /admin/upload-url failed:", err);
    return c.json({ error: "Failed to prepare video upload URL." }, 500);
  }
});

// Upload small video files (<9 MB) directly through the Function (fallback route)
app.post("/admin/upload", async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  try {
    const contentTypeHeader = (c.req.header("content-type") || "").toLowerCase();
    let fileBytes: Uint8Array;
    let mimeType = "";
    let era = "2010s";
    let rawTitle = "";
    let fallbackFileStem = "";

    if (contentTypeHeader.includes("multipart/form-data")) {
      const formData = await c.req.formData();
      const file = formData.get("file");
      const rawEra = String(formData.get("era") || "2010s");
      rawTitle = String(formData.get("title") || "").trim();
      if (ALLOWED_ERAS.has(rawEra)) era = rawEra;

      if (!(file instanceof File)) {
        return c.json({ error: "No video file provided in form data." }, 400);
      }
      if (file.size === 0) {
        return c.json({ error: "Uploaded file is empty." }, 400);
      }
      if (file.size > MAX_PROXY_UPLOAD_BYTES) {
        return c.json(
          { error: "Use /admin/upload-url for files larger than 9 MB." },
          413
        );
      }
      fallbackFileStem = file.name.replace(/\.[^.]+$/, "");
      mimeType = (file.type || "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_MIME_TO_EXT[mimeType]) {
        const lowerName = file.name.toLowerCase();
        if (lowerName.endsWith(".mp4")) mimeType = "video/mp4";
        else if (lowerName.endsWith(".webm")) mimeType = "video/webm";
        else if (lowerName.endsWith(".ogg")) mimeType = "video/ogg";
        else if (lowerName.endsWith(".mov")) mimeType = "video/quicktime";
      }
      fileBytes = new Uint8Array(await file.arrayBuffer());
    } else {
      mimeType = contentTypeHeader.split(";")[0].trim().toLowerCase();
      const rawEra = String(c.req.header("x-channel-era") || "2010s");
      rawTitle = String(c.req.header("x-channel-title") || "").trim();
      fallbackFileStem = String(c.req.header("x-file-name") || "").replace(
        /\.[^.]+$/,
        ""
      );
      if (ALLOWED_ERAS.has(rawEra)) era = rawEra;
      const buf = await c.req.arrayBuffer();
      if (buf.byteLength === 0) {
        return c.json({ error: "Uploaded body is empty." }, 400);
      }
      if (buf.byteLength > MAX_PROXY_UPLOAD_BYTES) {
        return c.json(
          { error: "Use /admin/upload-url for files larger than 9 MB." },
          413
        );
      }
      fileBytes = new Uint8Array(buf);
    }

    const ext = ALLOWED_MIME_TO_EXT[mimeType];
    if (!ext) {
      return c.json(
        { error: "Unsupported format. Upload .mp4, .webm, .ogg, or .mov video." },
        400
      );
    }

    const baseSlug = slugifyTitle(rawTitle || fallbackFileStem);
    const storageKey = await resolveUniqueStorageKey(era, baseSlug, ext);
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: storageKey,
        Body: fileBytes,
        ContentType: mimeType,
        CacheControl: "public, max-age=3600, must-revalidate",
      })
    );

    const endpoint = (process.env.AWS_ENDPOINT_URL_S3 || "").replace(/\/+$/, "");
    if (!endpoint) {
      return c.json({ error: "Storage endpoint is not configured." }, 500);
    }
    const videoUrl = `${endpoint}/${BUCKET_NAME}/${storageKey}`;

    return c.json({ storageKey, videoUrl }, 201);
  } catch (err) {
    console.error("POST /admin/upload failed:", err);
    return c.json({ error: "Failed to upload video file." }, 500);
  }
});

// Create a new channel
app.post("/admin/channels", async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  try {
    const body = (await c.req.json()) as Record<string, unknown>;
    const era = String(body.era || "").trim();
    const name = String(body.name || "").trim();
    const network = String(body.network || "").trim().slice(0, 60);
    const schedule = String(body.schedule || "").trim().slice(0, 32);
    const rawVideo = body.videoUrl ? String(body.videoUrl).trim() : "";
    const storageKey = body.storageKey ? String(body.storageKey).trim() : null;

    if (!ALLOWED_ERAS.has(era)) {
      return c.json({ error: "Era must be '2010s' or '1990s'." }, 400);
    }
    if (!name || name.length > 80) {
      return c.json({ error: "Channel title is required (1–80 chars)." }, 400);
    }
    if (rawVideo && !isValidVideoUrl(rawVideo)) {
      return c.json(
        { error: "Video URL must be a valid http(s) URL or local path." },
        400
      );
    }

    let channelNumber = Number(body.number);
    if (!Number.isInteger(channelNumber) || channelNumber < 1 || channelNumber > 99) {
      const nextRes = await pool.query<{ next_num: number }>(
        "SELECT COALESCE(MAX(channel_number), 0) + 1 AS next_num FROM channels WHERE era = $1",
        [era]
      );
      channelNumber = nextRes.rows[0]?.next_num || 1;
      if (channelNumber > 99) {
        return c.json({ error: "Maximum 99 channels reached for this era." }, 400);
      }
    }

    const res = await pool.query<ChannelRow>(
      `INSERT INTO channels (era, channel_number, name, network, schedule, video_url, storage_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, era, channel_number, name, network, schedule, video_url, storage_key, created_at, updated_at`,
      [era, channelNumber, name, network, schedule, rawVideo || null, storageKey || null]
    );

    return c.json({ channel: formatChannel(res.rows[0]) }, 201);
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return c.json(
        { error: "A channel with that number already exists in this era." },
        409
      );
    }
    console.error("POST /admin/channels failed:", err);
    return c.json({ error: "Failed to create channel." }, 500);
  }
});

// Update an existing channel
app.patch("/admin/channels/:id", async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const id = c.req.param("id");
  if (!/^\d+$/.test(id)) {
    return c.json({ error: "Invalid channel ID." }, 400);
  }

  try {
    const existingRes = await pool.query<ChannelRow>(
      `SELECT id, era, channel_number, name, network, schedule, video_url, storage_key, created_at, updated_at
       FROM channels WHERE id = $1 LIMIT 1`,
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return c.json({ error: "Channel not found." }, 404);
    }

    const body = (await c.req.json()) as Record<string, unknown>;
    const name =
      body.name !== undefined ? String(body.name).trim() : existing.name;
    const network =
      body.network !== undefined
        ? String(body.network).trim().slice(0, 60)
        : existing.network;
    const schedule =
      body.schedule !== undefined
        ? String(body.schedule).trim().slice(0, 32)
        : existing.schedule;
    const channelNumber =
      body.number !== undefined ? Number(body.number) : existing.channel_number;

    if (!name || name.length > 80) {
      return c.json({ error: "Channel title is required (1–80 chars)." }, 400);
    }
    if (!Number.isInteger(channelNumber) || channelNumber < 1 || channelNumber > 99) {
      return c.json({ error: "Channel number must be between 1 and 99." }, 400);
    }

    let videoUrl = existing.video_url;
    let storageKey = existing.storage_key;
    if ("videoUrl" in body) {
      const nextUrl = body.videoUrl ? String(body.videoUrl).trim() : "";
      if (nextUrl && !isValidVideoUrl(nextUrl)) {
        return c.json(
          { error: "Video URL must be a valid http(s) URL or local path." },
          400
        );
      }
      videoUrl = nextUrl || null;
      storageKey = body.storageKey ? String(body.storageKey).trim() : null;
    }

    const res = await pool.query<ChannelRow>(
      `UPDATE channels
       SET channel_number = $1,
           name = $2,
           network = $3,
           schedule = $4,
           video_url = $5,
           storage_key = $6,
           updated_at = NOW()
       WHERE id = $7
       RETURNING id, era, channel_number, name, network, schedule, video_url, storage_key, created_at, updated_at`,
      [channelNumber, name, network, schedule, videoUrl, storageKey, id]
    );

    // Clean up replaced/removed stored object
    if (existing.storage_key && existing.storage_key !== storageKey) {
      await deleteStoredObject(existing.storage_key);
    }

    return c.json({ channel: formatChannel(res.rows[0]) });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return c.json(
        { error: "Another channel in this era already uses that number." },
        409
      );
    }
    console.error("PATCH /admin/channels/:id failed:", err);
    return c.json({ error: "Failed to update channel." }, 500);
  }
});

// Delete a channel (and its stored video object, if any)
app.delete("/admin/channels/:id", async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const id = c.req.param("id");
  if (!/^\d+$/.test(id)) {
    return c.json({ error: "Invalid channel ID." }, 400);
  }

  try {
    const res = await pool.query<ChannelRow>(
      `DELETE FROM channels WHERE id = $1
       RETURNING id, era, channel_number, name, network, schedule, video_url, storage_key, created_at, updated_at`,
      [id]
    );
    const deleted = res.rows[0];
    if (!deleted) {
      return c.json({ error: "Channel not found." }, 404);
    }
    if (deleted.storage_key) {
      await deleteStoredObject(deleted.storage_key);
    }
    return c.json({ deletedId: String(deleted.id) });
  } catch (err) {
    console.error("DELETE /admin/channels/:id failed:", err);
    return c.json({ error: "Failed to delete channel." }, 500);
  }
});

export default app;
