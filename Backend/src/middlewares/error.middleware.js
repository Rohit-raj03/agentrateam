/**
 * 404 Not Found Middleware
 */
export const notFoundHandler = (req, res, next) => {
  const error = new Error(`Resource Not Found - ${req.originalUrl}`);
  error.statusCode = 404;
  res.status(404);
  next(error);
};

/**
 * Centralized Global Error Handler Middleware
 */
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode =
    Number(err?.statusCode || err?.status) ||
    (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = err?.message || "Internal Server Error";

  // Normalize Mongoose validation, cast, and duplicate key errors
  if (err?.name === "ValidationError") {
    statusCode = 400;
    const details = Object.values(err.errors || {})
      .map((e) => e?.message)
      .filter(Boolean);
    if (details.length > 0) {
      message = details.join(", ");
    }
  } else if (err?.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for ${err.path || "parameter"}`;
  } else if (err?.code === 11000) {
    statusCode = 409;
    const dupFields = Object.keys(err.keyPattern || err.keyValue || {});
    message = dupFields.length
      ? `${dupFields.join(", ")} already exists`
      : "Duplicate value violates unique constraint";
  }

  const isProduction =
    process.env.NODE_ENV === "production" ||
    (typeof process.env.NODE_ENV === "undefined" &&
      !process.argv.includes("--test"));

  // Sanitize 500 error messages in production to avoid leaking database errors, stack traces, or internal paths
  if (statusCode >= 500 && isProduction) {
    message = "Internal Server Error";
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err?.code && statusCode < 500 ? { code: err.code } : {}),
    stack: isProduction ? null : err?.stack,
  });
};
