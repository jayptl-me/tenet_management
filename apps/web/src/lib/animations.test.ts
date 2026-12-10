import { afterEach, describe, expect, test } from 'bun:test';
import { skeletonShimmer } from './animations';

type ShimmerResolver = (shouldReduceMotion?: boolean) => {
  backgroundPosition?: string;
  transition?: {
    repeat?: number;
    duration?: number;
    ease?: string;
  };
};

describe('skeletonShimmer reduced motion guard', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      // @ts-expect-error restoring undefined window in non-DOM test env
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  test('suppresses infinite backgroundPosition animation when reduced motion is true', () => {
    const resolver = skeletonShimmer.animate as ShimmerResolver;
    const result = resolver(true);

    expect(result.backgroundPosition).toBe('0% 0');
    expect(result.transition?.duration).toBe(0);
    expect(result.transition?.repeat).toBeUndefined();
  });

  test('runs infinite shimmer animation when reduced motion is false', () => {
    const resolver = skeletonShimmer.animate as ShimmerResolver;
    const result = resolver(false);

    expect(result.backgroundPosition).toBe('-200% 0');
    expect(result.transition?.repeat).toBe(Infinity);
    expect(result.transition?.duration).toBe(1.8);
  });

  test('reads prefers-reduced-motion media query when custom arg is omitted', () => {
    const resolver = skeletonShimmer.animate as ShimmerResolver;

    globalThis.window = {
      matchMedia: (query: string) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
        }) as MediaQueryList,
    } as Window & typeof globalThis;

    const reduced = resolver(undefined);
    expect(reduced.backgroundPosition).toBe('0% 0');
    expect(reduced.transition?.repeat).toBeUndefined();

    globalThis.window = {
      matchMedia: () =>
        ({
          matches: false,
        }) as MediaQueryList,
    } as Window & typeof globalThis;

    const normal = resolver(undefined);
    expect(normal.backgroundPosition).toBe('-200% 0');
    expect(normal.transition?.repeat).toBe(Infinity);
  });
});
