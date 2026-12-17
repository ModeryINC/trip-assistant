import { describe, expect, it, vi } from 'vitest';

import { compressPhoto, TARGET_BYTES, type Codec } from '../compress';

const MB = 1024 * 1024;

/** A fake codec: the output size follows pixels × quality, like a real encoder roughly does. */
function codec(width: number, height: number, bytesPerPixel = 1, type = 'image/webp') {
  const encode = vi.fn<Codec['encode']>(async (_image, w, h, quality, wanted) => {
    const size = Math.round(w * h * bytesPerPixel * quality);
    return new Blob([new Uint8Array(size)], { type: wanted === 'image/webp' ? type : wanted });
  });
  const close = vi.fn<() => void>();
  const decode = vi.fn<Codec['decode']>(async () => ({ width, height, close }));
  return { decode, encode, close };
}

const file = new File(['x'], 'IMG_0001.HEIC', { type: 'image/heic' });

describe('compressPhoto', () => {
  it('keeps a small photo at full size in WebP', async () => {
    const c = codec(1600, 1200, 0.5);
    const photo = await compressPhoto(file, c);
    expect(photo).toMatchObject({ width: 1600, height: 1200 });
    expect(photo.blob.type).toBe('image/webp');
    expect(c.encode).toHaveBeenCalledTimes(1);
    expect(c.close).toHaveBeenCalled();
  });

  it('lowers quality, then size, until it is about 2 MB', async () => {
    const c = codec(4000, 3000, 0.4);
    const photo = await compressPhoto(file, c);
    expect(photo.blob.size).toBeLessThanOrEqual(TARGET_BYTES);
    expect(photo.blob.size).toBeGreaterThan(TARGET_BYTES / 4); // not crushed
    expect(Math.max(photo.width, photo.height)).toBeLessThanOrEqual(4096);
  });

  it('never makes a huge picture larger than 4096 px on its long side', async () => {
    const c = codec(8000, 6000, 0.01);
    const photo = await compressPhoto(file, c);
    expect(photo).toMatchObject({ width: 4096, height: 3072 });
  });

  it('falls back to JPEG where the browser cannot write WebP', async () => {
    const c = codec(1600, 1200, 0.5, 'image/png');
    const photo = await compressPhoto(file, c);
    expect(photo.blob.type).toBe('image/jpeg');
  });

  it('gives up with a clear error when it cannot get under the backend limit', async () => {
    const c = codec(1000, 1000, 100);
    await expect(compressPhoto(file, c)).rejects.toThrow('photo_too_large');
  });

  it('is under the 10 MB the backend accepts', () => {
    expect(TARGET_BYTES).toBeLessThan(10 * MB);
  });
});
