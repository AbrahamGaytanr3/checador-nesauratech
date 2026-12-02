import { MAX_DOCUMENT_BYTES } from "@/lib/validation/absences";

/** Un PDF real empieza con "%PDF-". No basta con confiar en la extensión ni en el tipo MIME del navegador. */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  const sig = [0x25, 0x50, 0x44, 0x46, 0x2d];
  return bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b);
}

export type DocumentCheck = { ok: true } | { ok: false; message: string };

/** Valida tamaño y firma del archivo antes de subirlo (el bucket vuelve a limitar tamaño y tipo). */
export function checkDocument(bytes: Uint8Array): DocumentCheck {
  if (bytes.length === 0) return { ok: false, message: "El archivo está vacío." };
  if (bytes.length > MAX_DOCUMENT_BYTES) return { ok: false, message: "El PDF no puede pesar más de 5 MB." };
  if (!hasPdfSignature(bytes)) return { ok: false, message: "El comprobante debe ser un archivo PDF." };
  return { ok: true };
}
