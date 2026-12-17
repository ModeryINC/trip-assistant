/**
 * A photo made small enough to live inside the exported HTML file (section 13.4): fetched,
 * scaled so its longer side is at most `maxSide`, and turned into a JPEG data: URL
 * (JPEG, as every browser can encode it on a canvas). null when the photo cannot be read.
 */
export async function photoDataUrl(url: string, maxSide = 1200, quality = 0.72) {
  try {
    const blob = await (await fetch(url)).blob();
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return { src: canvas.toDataURL('image/jpeg', quality), width, height };
  } catch {
    return null;
  }
}
