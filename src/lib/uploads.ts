import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "./env";
import { sha256Hex } from "./security";
import { getSupabaseAdminClient } from "./supabase/admin";
import type { EntityId } from "./types";

export type AllowedImageMime = "image/png" | "image/jpeg" | "image/webp";

const EXT_BY_MIME: Record<AllowedImageMime, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

/**
 * Validates image binary signatures (magic bytes) rather than trusting file extension or MIME headers.
 */
export function detectImageMimeFromBytes(buffer: Buffer): AllowedImageMime | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * Pure-JS binary header parser for PNG, JPEG, and WEBP image dimensions.
 * Prevents decompression bomb / pixel-flood payloads before OCR decoding.
 */
export function readImageDimensions(
  buffer: Buffer,
  mime: AllowedImageMime
): ImageDimensions | null {
  if (mime === "image/png") {
    if (buffer.length < 24) return null;
    if (buffer.subarray(12, 16).toString("ascii") !== "IHDR") return null;
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (mime === "image/jpeg") {
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        offset += 2;
        continue;
      }
      if (offset + 3 >= buffer.length) break;
      const segLen = buffer.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      // SOF0–SOF3, SOF5–SOF7, SOF9–SOF11, SOF13–SOF15 contain image height/width
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 9 <= buffer.length) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          return width > 0 && height > 0 ? { width, height } : null;
        }
        return null;
      }
      offset += 2 + segLen;
    }
    return null;
  }

  if (mime === "image/webp") {
    if (buffer.length < 30) return null;
    const chunk = buffer.subarray(12, 16).toString("ascii");
    if (chunk === "VP8X" && buffer.length >= 30) {
      const width = 1 + buffer.readUIntLE(24, 3);
      const height = 1 + buffer.readUIntLE(27, 3);
      return { width, height };
    }
    if (chunk === "VP8 " && buffer.length >= 30) {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8L" && buffer.length >= 25) {
      const b0 = buffer[21];
      const b1 = buffer[22];
      const b2 = buffer[23];
      const b3 = buffer[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { width, height };
    }
  }

  return null;
}

/**
 * Strips unnecessary metadata chunks/segments (EXIF, XMP, comments, text chunks)
 * from JPEG and PNG images without needing native image processing libraries.
 */
export function stripImageMetadata(
  buffer: Buffer,
  mime: AllowedImageMime
): Buffer {
  if (mime === "image/png") {
    const out: Buffer[] = [buffer.subarray(0, 8)];
    const droppedChunks = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
    let offset = 8;
    while (offset + 8 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const chunkType = buffer.subarray(offset + 4, offset + 8).toString("ascii");
      const total = 12 + length;
      if (offset + total > buffer.length) {
        return buffer; // malformed; preserve validation error handling elsewhere
      }
      if (!droppedChunks.has(chunkType)) {
        out.push(buffer.subarray(offset, offset + total));
      }
      offset += total;
      if (chunkType === "IEND") break;
    }
    return Buffer.concat(out);
  }

  if (mime === "image/jpeg") {
    const out: Buffer[] = [buffer.subarray(0, 2)]; // SOI
    let offset = 2;
    while (offset + 4 <= buffer.length) {
      if (buffer[offset] !== 0xff) {
        return buffer;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xda) {
        // Start of Scan: copy remainder verbatim
        out.push(buffer.subarray(offset));
        return Buffer.concat(out);
      }
      if (marker === 0xd9) {
        out.push(buffer.subarray(offset, offset + 2));
        return Buffer.concat(out);
      }
      if (offset + 4 > buffer.length) break;
      const segLen = buffer.readUInt16BE(offset + 2);
      const total = 2 + segLen;
      if (segLen < 2 || offset + total > buffer.length) {
        return buffer;
      }
      // Drop EXIF/XMP (APP1), Photoshop (APP13), other metadata (APP2–APP15 except JFIF APP0), and COM (FE)
      const isStrippable =
        marker === 0xfe ||
        (marker >= 0xe1 && marker <= 0xef);
      if (!isStrippable) {
        out.push(buffer.subarray(offset, offset + total));
      }
      offset += total;
    }
    return Buffer.concat(out);
  }

  return buffer;
}

export interface ValidatedImage {
  buffer: Buffer;
  mime: AllowedImageMime;
  ext: string;
  size: number;
  sha256: string;
  dimensions: ImageDimensions | null;
}

/**
 * Validates size, magic bytes, dimensions, strips metadata, and computes SHA-256.
 * Note: callers MUST check `file.size` against `env.maxUploadBytes` BEFORE reading `arrayBuffer()`.
 */
export function validateAndSanitizeImageBuffer(rawBuffer: Buffer): ValidatedImage {
  if (rawBuffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (rawBuffer.length > env.maxUploadBytes) {
    const mb = Math.round((env.maxUploadBytes / (1024 * 1024)) * 10) / 10;
    throw new Error(`Screenshot exceeds the ${mb} MB limit.`);
  }

  const mime = detectImageMimeFromBytes(rawBuffer);
  if (!mime) {
    throw new Error("Invalid image format. Only PNG, JPEG, or WEBP screenshots are allowed.");
  }

  const dimensions = readImageDimensions(rawBuffer, mime);
  if (dimensions) {
    if (
      dimensions.width > env.maxImageDimension ||
      dimensions.height > env.maxImageDimension ||
      dimensions.width * dimensions.height > env.maxImagePixels
    ) {
      throw new Error(
        `Screenshot dimensions (${dimensions.width}x${dimensions.height}) exceed safety limits.`
      );
    }
  }

  // Compute hash on original uploaded bytes so exact re-uploads of the same receipt are always detected
  const sha256 = sha256Hex(rawBuffer);
  const sanitized = stripImageMetadata(rawBuffer, mime);

  return {
    buffer: sanitized,
    mime,
    ext: EXT_BY_MIME[mime],
    size: sanitized.length,
    sha256,
    dimensions,
  };
}

export function buildStorageObjectKey(params: {
  eventId: EntityId;
  registrationId: EntityId;
  ext: string;
  submissionId?: string;
}): string {
  const safeEvent = String(params.eventId).replace(/[^a-zA-Z0-9-]/g, "");
  const safeReg = String(params.registrationId).replace(/[^a-zA-Z0-9-]/g, "");
  const safeSub = (params.submissionId || crypto.randomUUID()).replace(
    /[^a-zA-Z0-9-]/g,
    ""
  );
  const safeExt = params.ext.startsWith(".") ? params.ext.toLowerCase() : `.${params.ext.toLowerCase()}`;
  return `events/${safeEvent}/registrations/${safeReg}/${safeSub}${safeExt}`;
}

export interface StoredUpload {
  storageKey: string;
  relativeFilename: string;
  mime: AllowedImageMime;
  size: number;
  sha256: string;
}

/**
 * Legacy local-disk save retained for SQLite mode and direct unit tests.
 */
export function savePaymentScreenshot(buffer: Buffer): StoredUpload & { absolutePath: string } {
  const validated = validateAndSanitizeImageBuffer(buffer);
  const uploadDir = env.uploadDir;
  fs.mkdirSync(uploadDir, { recursive: true });

  const filename = `${crypto.randomUUID()}${validated.ext}`;
  const absolutePath = path.join(uploadDir, filename);
  fs.writeFileSync(absolutePath, validated.buffer);

  return {
    storageKey: filename,
    relativeFilename: filename,
    absolutePath,
    mime: validated.mime,
    size: validated.size,
    sha256: validated.sha256,
  };
}

/**
 * Provider-aware private screenshot upload.
 * - `sqlite`: writes to local UPLOAD_DIR outside public/
 * - `supabase`: uploads to private bucket `payment-screenshots` using non-PII object key
 */
export async function storePaymentScreenshot(
  rawBuffer: Buffer,
  context: { eventId: EntityId; registrationId: EntityId }
): Promise<StoredUpload> {
  const validated = validateAndSanitizeImageBuffer(rawBuffer);

  if (env.databaseProvider === "supabase") {
    const objectKey = buildStorageObjectKey({
      eventId: context.eventId,
      registrationId: context.registrationId,
      ext: validated.ext,
    });
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(env.supabaseStorageBucket)
      .upload(objectKey, validated.buffer, {
        contentType: validated.mime,
        upsert: false,
        cacheControl: "0",
      });

    if (error) {
      throw new Error(`Private storage upload failed: ${error.message}`);
    }

    return {
      storageKey: objectKey,
      relativeFilename: objectKey,
      mime: validated.mime,
      size: validated.size,
      sha256: validated.sha256,
    };
  }

  const local = savePaymentScreenshot(rawBuffer);
  return {
    storageKey: local.storageKey,
    relativeFilename: local.relativeFilename,
    mime: local.mime,
    size: local.size,
    sha256: local.sha256,
  };
}

/**
 * Safely resolves a local stored screenshot filename strictly inside UPLOAD_DIR.
 */
export function resolveUploadPathSafe(relativeFilename: string): string | null {
  if (!relativeFilename || relativeFilename.includes("..") || /[/\\]/.test(relativeFilename)) {
    return null;
  }
  if (!/^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i.test(relativeFilename)) {
    return null;
  }
  const uploadDir = path.resolve(env.uploadDir);
  const resolved = path.resolve(uploadDir, relativeFilename);
  if (!resolved.startsWith(uploadDir + path.sep)) {
    return null;
  }
  return resolved;
}

export function isValidSupabaseStorageKey(key: string): boolean {
  if (!key || key.includes("..") || key.startsWith("/") || key.includes("\\")) {
    return false;
  }
  return /^events\/[a-zA-Z0-9-]+\/registrations\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+\.(png|jpg|jpeg|webp)$/i.test(
    key
  );
}

/**
 * Provider-aware private screenshot read (returns raw bytes for server-side streaming or OCR).
 */
export async function readStoredPaymentScreenshot(storageKey: string): Promise<Buffer | null> {
  if (!storageKey) return null;

  if (env.databaseProvider === "supabase") {
    if (!isValidSupabaseStorageKey(storageKey)) return null;
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.storage
      .from(env.supabaseStorageBucket)
      .download(storageKey);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  }

  const fullPath = resolveUploadPathSafe(storageKey);
  if (!fullPath || !fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

/**
 * Provider-aware screenshot removal (for rollback cleanup or admin deletion).
 */
export async function deleteStoredPaymentScreenshot(storageKey: string): Promise<void> {
  if (!storageKey) return;

  if (env.databaseProvider === "supabase") {
    if (!isValidSupabaseStorageKey(storageKey)) return;
    const supabase = getSupabaseAdminClient();
    await supabase.storage.from(env.supabaseStorageBucket).remove([storageKey]);
    return;
  }

  const fullPath = resolveUploadPathSafe(storageKey);
  if (fullPath && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

/**
 * Generates a short-lived signed URL for Supabase Storage private screenshots.
 * Never creates permanent public URLs. Default TTL: 60 seconds.
 */
export async function createShortLivedScreenshotSignedUrl(
  storageKey: string,
  expiresInSeconds = 60
): Promise<string | null> {
  if (env.databaseProvider !== "supabase") return null;
  if (!isValidSupabaseStorageKey(storageKey)) return null;
  const ttl = Math.max(10, Math.min(300, Math.floor(expiresInSeconds)));
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from(env.supabaseStorageBucket)
    .createSignedUrl(storageKey, ttl);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
