import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { zodResolver } from './zodResolver';

const resolverOptions = {
  fields: {},
  shouldUseNativeValidation: false,
} as const;

describe('zodResolver', () => {
  const schema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    rent: z.coerce.number().min(1000, 'Rent must be at least 1000'),
    contact: z.object({
      email: z.string().email('Enter a valid email'),
    }),
  });

  it('returns parsed and coerced values with empty errors for valid input', async () => {
    const resolver = zodResolver(schema);
    const result = await resolver(
      {
        name: 'Asha',
        rent: '8500' as unknown as number,
        contact: { email: 'asha@example.com' },
      },
      undefined,
      resolverOptions,
    );

    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      name: 'Asha',
      rent: 8500,
      contact: { email: 'asha@example.com' },
    });
  });

  it('maps top-level and nested Zod 4 validation errors into react-hook-form error shape', async () => {
    const resolver = zodResolver(schema);
    const result = await resolver(
      {
        name: 'A',
        rent: 500,
        contact: { email: 'not-an-email' },
      },
      undefined,
      resolverOptions,
    );

    expect(result.values).toEqual({});
    expect(result.errors.name?.message).toBe('Name must be at least 2 characters');
    expect(result.errors.rent?.message).toBe('Rent must be at least 1000');
    expect(result.errors.contact?.email?.message).toBe('Enter a valid email');
  });
});
