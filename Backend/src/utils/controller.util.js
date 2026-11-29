import mongoose from "mongoose";

/**
 * Parse page & limit query params while preserving PERF-03 default boundaries.
 */
export const parsePagination = (query = {}, maxLimit = 100) => {
  const { page, limit } = query || {};
  const isPaginated = page !== undefined || limit !== undefined;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = isPaginated
    ? Math.min(maxLimit, Math.max(1, parseInt(limit, 10) || 20))
    : maxLimit;
  const skip = (pageNum - 1) * limitNum;
  return { isPaginated, pageNum, limitNum, skip };
};

/**
 * Express middleware validating one or more ObjectId route params upfront.
 */
export const validateObjectIdParams = (...paramNames) => (req, res, next) => {
  for (const paramName of paramNames) {
    const value = req.params?.[paramName];
    if (value !== undefined && !mongoose.Types.ObjectId.isValid(value)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${paramName} format`,
      });
    }
  }
  return next();
};
