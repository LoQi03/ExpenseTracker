/** A szerver által elfogadott típusok (AD-7). */
const SERVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** A kép dekódolása; az EXIF forgatást a böngésző alkalmazza, ahol tudja. */
async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // Régebbi böngésző: az <img> útvonal következik.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * AD-7: a hosszabbik oldal legfeljebb `maxSide` px, JPEG ~0,85 minőséggel.
 * Ha a böngésző nem tudja dekódolni, de a fájl eleve elfogadható, az eredetit adja vissza.
 */
export async function downscaleImage(file: Blob, maxSide = 2000, quality = 0.85): Promise<Blob> {
  let decoded: Awaited<ReturnType<typeof decode>>;
  try {
    decoded = await decode(file);
  } catch {
    if (SERVER_TYPES.includes(file.type) && file.size <= MAX_UPLOAD_BYTES) return file;
    throw new Error('Ezt a képet nem sikerült megnyitni. Próbáld JPEG vagy PNG formátumban.');
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('A kép feldolgozása nem sikerült.');
    // Átlátszó PNG-nél fehér háttér, hogy a JPEG ne legyen fekete.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('A kép feldolgozása nem sikerült.');
    return blob;
  } finally {
    decoded.close();
  }
}
