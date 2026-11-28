const rateLimit = require('express-rate-limit');

const isTest = process.env.NODE_ENV === 'test';

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 5000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests. Please wait a moment and try again.'
  }
});

const voiceLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 5000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'VOICE_RATE_LIMIT',
    message: 'Voice processing limit reached. Please wait a few seconds.'
  }
});

module.exports = { apiLimiter, voiceLimiter };
