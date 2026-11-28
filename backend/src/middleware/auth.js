const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const ASHAWorker = require('../models/ASHAWorker');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Authentication token required'
      });
    }

    const decoded = jwt.verify(token, env.JWT_SECRET);
    const worker = await ASHAWorker.findById(decoded.sub);
    if (!worker) {
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'ASHA worker account not found'
      });
    }

    req.worker = worker;
    req.workerId = worker._id.toString();
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Session expired. Please log in again (your draft is saved locally).'
      });
    }
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Invalid authentication token'
    });
  }
}

module.exports = { requireAuth };
