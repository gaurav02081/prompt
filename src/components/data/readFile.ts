import { IMAGE_MAX_SIDE, IMAGE_QUALITY, bytesToBase64, scaledSize, stripDataUrl } from "@/lib/upload";

/** Browser-only file readers for the upload slots (they need canvas and FileReader). */

export interface EncodedFile {
  data: string;
  mimeType: string;
}

/** Raw file bytes as base64 (no `data:` prefix). */
export async function fileToBase64(file: File): Promise<EncodedFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { data: bytesToBase64(bytes), mimeType: file.type || "application/octet-stream" };
}

/**
 * Downscales an image to at most IMAGE_MAX_SIDE px on its longest side as JPEG, which keeps
 * uploads small and fast. Formats the browser cannot decode (often HEIC) are sent unchanged.
 */
export async function downscaleImage(file: File): Promise<EncodedFile> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return fileToBase64(file);
  }
  const { width, height } = scaledSize(bitmap.width, bitmap.height, IMAGE_MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return fileToBase64(file);
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { data: stripDataUrl(canvas.toDataURL("image/jpeg", IMAGE_QUALITY)), mimeType: "image/jpeg" };
}
