import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * Wraps React.lazy with automatic transient retries (without forcing full-page reloads
 * that can trigger proxy rate limits during active sessions).
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    const delays = [0, 600, 1400, 2600];
    let lastError: unknown;

    for (let i = 0; i < delays.length; i++) {
      if (delays[i] > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, delays[i]));
      }
      try {
        return await importer();
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError;
  });
}
