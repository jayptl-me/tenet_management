/**
 * Standard Mongoose `toJSON` transform shared across API models.
 *
 * Normalizes `_id` to a string `id` and strips Mongoose internal fields
 * (`_id`, `__v`) while preserving all other document fields and virtuals.
 */
export function standardToJsonTransform(
  _doc: unknown,
  ret: Record<string, unknown>,
): Record<string, unknown> {
  ret.id = String(ret._id ?? '');
  delete ret._id;
  delete ret.__v;
  return ret;
}

/**
 * Shared Mongoose schema `toJSON` option object for standard API models.
 */
export const standardToJson = {
  virtuals: true,
  transform: standardToJsonTransform,
};
