/** About 2 MB per photo (the user's choice): sharp on a phone, light on the field connection. */
export const TARGET_BYTES = 2 * 1024 * 1024;
const LIMIT_BYTES = 10 * 1024 * 1024; // backend MAX_BYTES
const MAX_EDGE = 4096;
const QUALITIES = [0.9, 0.82, 0.74];
const MIN_EDGE = 640;

interface Decoded {
  width: number;
  height: number;
  close(): void;
}

/** Decoding and encoding, injectable for tests (jsdom has no canvas). */
export interface Codec {
  decode(file: Blob): Promise<Decoded>;
  encode(
    image: Decoded,
    width: number,
    height: number,
    quality: number,
    type: string,
  ): Promise<Blob>;
}

export interface CompressedPhoto {
  blob: Blob;
  width: number;
  height: number;
}

const browserCodec: Codec = {
  // EXIF orientation applied; re-encoding also drops EXIF (and with it the camera's GPS tag).
  decode: (file) => createImageBitmap(file, { imageOrientation: 'from-image' }),
  async encode(image, width, height, quality, type) {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d')!.drawImage(image as ImageBitmap, 0, 0, width, height);
    return canvas.convertToBlob({ type, quality });
  },
};

/**
 * Re-encodes a camera photo as WebP (JPEG where the browser cannot write WebP) of about
 * 2 MB: first lower quality, then a smaller picture. Throws `photo_too_large` if even the
 * smallest attempt is over what the backend accepts.
 */
export async function compressPhoto(
  file: Blob,
  codec: Codec = browserCodec,
  maxEdge = MAX_EDGE,
): Promise<CompressedPhoto> {
  const image = await codec.decode(file);
  try {
    let scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
    let type = 'image/webp';
    let best: CompressedPhoto | null = null;
    for (;;) {
      const width = Math.round(image.width * scale);
      const height = Math.round(image.height * scale);
      for (const quality of QUALITIES) {
        let blob = await codec.encode(image, width, height, quality, type);
        if (blob.type !== type) {
          type = 'image/jpeg'; // Safari before WebP encoding: falls back to PNG, far too big
          blob = await codec.encode(image, width, height, quality, type);
        }
        if (!best || blob.size < best.blob.size) best = { blob, width, height };
        if (blob.size <= TARGET_BYTES) return { blob, width, height };
      }
      if (Math.max(width, height) * 0.75 < MIN_EDGE) break;
      scale *= 0.75;
    }
    if (best && best.blob.size <= LIMIT_BYTES) return best;
    throw new Error('photo_too_large');
  } finally {
    image.close();
  }
}
