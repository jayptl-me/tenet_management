import { zodResolver as upstreamZodResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

/**
 * Compatibility boundary for zod v4 forms.
 *
 * The upstream resolver is the runtime boundary that understands zod 4 error
 * issues. Its static input type is stricter than the form types this app used
 * with zod 3 coercion fields, so the resolver is typed here by the schema's
 * output shape while the schema remains the runtime truth.
 */
export function zodResolver<TFieldValues extends FieldValues = FieldValues>(
  schema: ZodType<TFieldValues, unknown>,
  schemaOptions?: unknown,
  resolverOptions?: unknown,
): Resolver<TFieldValues, unknown, TFieldValues> {
  const resolve = upstreamZodResolver as (
    value: ZodType<TFieldValues, unknown>,
    options?: unknown,
    resolverOptions?: unknown,
  ) => unknown;
  return resolve(schema, schemaOptions, resolverOptions) as Resolver<
    TFieldValues,
    unknown,
    TFieldValues
  >;
}
