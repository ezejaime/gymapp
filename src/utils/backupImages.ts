import type { BackupExerciseImage } from "../types/backup";

export async function blobToBase64(blob: Blob) {
  if (typeof blob.arrayBuffer === "function") {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";

    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }

    return btoa(binary);
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("No se pudo leer la imagen del backup."));
        return;
      }

      resolve(reader.result.split(",")[1] ?? "");
    };
    reader.onerror = () => reject(new Error("No se pudo leer la imagen del backup."));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

export async function serializeExerciseImage(blob: Blob): Promise<BackupExerciseImage> {
  return { mime_type: blob.type, blob_base64: await blobToBase64(blob) };
}

export function deserializeExerciseImage(image?: BackupExerciseImage) {
  return image ? base64ToBlob(image.blob_base64, image.mime_type) : undefined;
}

export function isBackupExerciseImage(value: unknown): value is BackupExerciseImage {
  if (typeof value !== "object" || value === null) return false;

  const image = value as Record<string, unknown>;
  return typeof image.mime_type === "string" && typeof image.blob_base64 === "string";
}
