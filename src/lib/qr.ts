import QRCode from "qrcode";

export function isPlaceholderOrEmpty(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return trimmed === "" || /^\[.+\]$/.test(trimmed);
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const safeUpi = isPlaceholderOrEmpty(params.upiId)
    ? "demo.eventhub@dummybank"
    : params.upiId.trim();
  const safeName = isPlaceholderOrEmpty(params.payeeName)
    ? "IEDC_EVENTHUB_PLACEHOLDER"
    : params.payeeName.trim();

  const url = new URLSearchParams();
  url.set("pa", safeUpi);
  url.set("pn", safeName);
  if (params.amount > 0) {
    url.set("am", params.amount.toFixed(2));
  }
  url.set("cu", "INR");
  if (params.note) {
    url.set("tn", params.note.slice(0, 60));
  }
  return `upi://pay?${url.toString()}`;
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}
