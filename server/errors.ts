import type { ContentfulStatusCode } from 'hono/utils/http-status';

/**
 * An error the API answers with: `{ error: <message for the user>, code, ...extra }`.
 * Codes the app reacts to: unauthenticated, forbidden (with `canPropose`), conflict, integrity,
 * not_found, rate_limited.
 */
export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const notFound = (what = 'gia phả') => new ApiError(404, 'not_found', `Không tìm thấy ${what}.`);
