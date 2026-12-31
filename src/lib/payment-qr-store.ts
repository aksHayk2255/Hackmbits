import { env } from "./env";
import { getDataLayer } from "./data";
import { getSupabaseAdminClient } from "./supabase/admin";
import { getDb } from "./db/connection";

export const CUSTOM_UPI_QR_SETTING_KEY = "payment_qr_data_url";
export const MAX_UPI_QR_BYTES = 2 * 1024 * 1024; // 2 MB

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/;
const SAFE_DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidUpiId(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 320) return false;
  return UPI_ID_REGEX.test(trimmed);
}

export function isSafeQrDataUrl(raw: string): boolean {
  return SAFE_DATA_URL_REGEX.test(raw);
}

export async function getCustomPaymentQrDataUrl(): Promise<string> {
  const map = await getDataLayer().siteSettings.getMap();
  const val = (map[CUSTOM_UPI_QR_SETTING_KEY] || "").trim();
  return isSafeQrDataUrl(val) ? val : "";
}

export async function saveCustomPaymentQrDataUrl(dataUrl: string): Promise<void> {
  if (dataUrl && !isSafeQrDataUrl(dataUrl)) {
    throw new Error("Invalid QR image encoding.");
  }

  if (env.databaseProvider === "supabase") {
    const client = getSupabaseAdminClient();
    const { error } = await client.from("site_settings").upsert(
      {
        key: CUSTOM_UPI_QR_SETTING_KEY,
        value: dataUrl,
        category: "internal",
        label: "Custom UPI QR Image",
        description: "Uploaded official Google Pay / UPI QR image (data URL).",
        input_type: "text",
        default_placeholder: "",
      },
      { onConflict: "key" }
    );
    if (error) {
      throw new Error(`Could not save QR image: ${error.message}`);
    }
    return;
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO site_settings (key, value, category, label, description, input_type, default_placeholder, updated_at)
     VALUES (?, ?, 'internal', 'Custom UPI QR Image', 'Uploaded official Google Pay / UPI QR image.', 'text', '', datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(CUSTOM_UPI_QR_SETTING_KEY, dataUrl);
}

export async function deleteCustomPaymentQrDataUrl(): Promise<void> {
  await saveCustomPaymentQrDataUrl("");
}
