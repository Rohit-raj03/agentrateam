/**
 * Operational application error with explicit HTTP status code.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, code = undefined) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

/**
 * Wrap async Express route handlers and forward rejections to error middleware.
 * Falls back to rethrowing if invoked directly in unit tests without `next`.
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch((err) => {
    if (typeof next === "function") {
      return next(err);
    }
    throw err;
  });

export default { AppError, asyncHandler };
