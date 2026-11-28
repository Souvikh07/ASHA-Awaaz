const mongoose = require('mongoose');
const { ZodError } = require('zod');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
}

function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: err.issues.map((i) => `${i.path.join('.') || 'field'}: ${i.message}`).join('; ')
    });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_ID',
      message: `Invalid ${err.path || 'identifier'} format`
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const msgs = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      code: 'MODEL_VALIDATION_ERROR',
      message: msgs.join('; ')
    });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_RECORD',
      message: 'Record already exists'
    });
  }

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds allowed size limit'
    });
  }

  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      code: 'AUDIO_TOO_LARGE',
      message: 'Audio file exceeds 5 MB limit (max 60 seconds)'
    });
  }

  const status = err.statusCode || 500;
  const code = err.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message =
    status === 500 && process.env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred'
      : err.message || 'Request failed';

  if (status === 500 && process.env.NODE_ENV !== 'test') {
    console.error('[Error]', code, err.message);
  }

  return res.status(status).json({
    success: false,
    code,
    message
  });
}

module.exports = { notFoundHandler, errorHandler };
