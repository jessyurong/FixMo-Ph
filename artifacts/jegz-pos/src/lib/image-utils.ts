/**
 * Catalog Image Utilities
 *
 * Shared "resize + compress to a data URL" helper for product and service
 * photos. Mirrors the shop-logo flow: the result is stored as a persistent
 * data URL (not an object URL), so it survives refresh/restart once written
 * to IndexedDB and is included in backups automatically.
 */

export const ITEM_IMAGE_ACCEPT = ['image/png', 'image/jpeg', 'image/webp'];
export const ITEM_IMAGE_ACCEPT_ATTR = 'image/png,image/jpeg,image/webp';
export const ITEM_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const ITEM_IMAGE_MAX_DIMENSION = 600;
export const ITEM_IMAGE_QUALITY = 0.8;

/** Pixel-level flattening color for generated JPEG/WebP fallbacks. */
const IMAGE_FLATTEN_BACKGROUND = '#ffffff';

export interface ResizeImageOptions {
  /** Longest edge in pixels. Defaults to 600. */
  maxDimension?: number;
  /** Maximum accepted source file size in bytes. Defaults to 5 MB. */
  maxBytes?: number;
  /** Compression quality (0–1) for lossy formats. Defaults to 0.8. */
  quality?: number;
  /** Accepted MIME types. Defaults to PNG/JPEG/WEBP. */
  accept?: string[];
}

/** Validate a source file before processing. Returns an error message or null. */
export function validateImageFile(file: File, opts: ResizeImageOptions = {}): string | null {
  const accept = opts.accept ?? ITEM_IMAGE_ACCEPT;
  const maxBytes = opts.maxBytes ?? ITEM_IMAGE_MAX_BYTES;

  if (!accept.includes(file.type)) {
    return 'Unsupported file type. Please choose a PNG, JPG, or WEBP image.';
  }
  if (file.size > maxBytes) {
    return `Image is too large (max ${Math.round(maxBytes / (1024 * 1024))} MB).`;
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the image file.'));
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image processing is not available.'));
      return;
    }
    const img = new Image();
    img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    img.onload = () => resolve(img);
    img.src = src;
  });
}

/**
 * Read an image file, downscale it to fit within `maxDimension`, and return a
 * compressed data URL suitable for IndexedDB storage. Prefers WebP and falls
 * back to JPEG when the browser cannot encode WebP.
 */
export async function fileToResizedImageDataUrl(
  file: File,
  opts: ResizeImageOptions = {},
): Promise<string> {
  const invalid = validateImageFile(file, opts);
  if (invalid) throw new Error(invalid);

  const maxDimension = opts.maxDimension ?? ITEM_IMAGE_MAX_DIMENSION;
  const quality = opts.quality ?? ITEM_IMAGE_QUALITY;

  const source = await readFileAsDataUrl(file);
  const img = await loadImage(source);

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported in this browser.');

  // Flatten transparency to white for JPEG fallback friendliness.
  ctx.fillStyle = IMAGE_FLATTEN_BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (!dataUrl || dataUrl === 'data:,') {
    throw new Error('Failed to process the image.');
  }
  return dataUrl;
}
