const rateLimit = require('express-rate-limit');

/**
 * Global rate limiter — applies to all API routes.
 */
const globalRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // 200 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'TooManyRequests',
    message: 'Too many requests, please try again later.',
  },
});

/**
 * Strict rate limiter for auth endpoints (login, register).
 * Prevents brute-force attacks.
 */
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'TooManyRequests',
    message:
      'Too many authentication attempts. Please wait 15 minutes before trying again.',
  },
});

/**
 * Token refresh rate limiter.
 */
const refreshRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 refresh attempts per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'TooManyRequests',
    message: 'Too many token refresh attempts.',
  },
});

module.exports = { globalRateLimit, authRateLimit, refreshRateLimit };
