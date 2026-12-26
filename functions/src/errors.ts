export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
export const unauthenticated = (code = 'signed_out', m = 'Sign in to continue.') => new ApiError(401, code, m);
/** Used for records the caller may not know about, so a denied request does not confirm that something exists. */
export const notFound = (m = 'Not found.') => new ApiError(404, 'not_found', m);
export const forbidden = (code = 'forbidden', m = 'You do not have access to this.') => new ApiError(403, code, m);
export const invalid = (m: string) => new ApiError(400, 'invalid', m);
export const conflict = (code: string, m: string) => new ApiError(409, code, m);
