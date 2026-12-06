import { z } from 'zod';
import { env } from './env.js';

const HTTP_PROTOCOL = /^https?:\/\//i;

/**
 * A stored image URL: http(s) only, bounded length. Shared by every route that
 * takes a client-supplied image link so the scheme rule has one home.
 */
export const httpImageUrlSchema = z
  .string()
  .url('Photo must be a valid URL')
  .max(2048, 'Photo URL too long')
  .refine((value) => HTTP_PROTOCOL.test(value), 'Photo URL must use http or https');

/**
 * True only when `value` points at the image host this deployment uploads to.
 *
 * Every receipt screenshot and profile photo we serve is produced by our own
 * upload endpoints, so any other origin is a URL somebody typed in. An admin
 * opening the receipt would then fetch that origin from their own browser
 * (tracking pixel, IP leak, LAN target), and the "evidence" could later point
 * anywhere. Foreign origins are refused at the edge and never redirected to.
 */
export function isOwnImageUrl(value: string): boolean {
  if (!HTTP_PROTOCOL.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  const cloudName = env.CLOUDINARY_CLOUD_NAME.toLowerCase();
  return host === 'res.cloudinary.com' && url.pathname.toLowerCase().startsWith(`/${cloudName}/`);
}

/** Same shape as {@link httpImageUrlSchema}, but the origin must be ours. */
export const ownImageUrlSchema = httpImageUrlSchema.refine(
  (value) => isOwnImageUrl(value),
  'Photo must be uploaded through this property, not linked from another site',
);
