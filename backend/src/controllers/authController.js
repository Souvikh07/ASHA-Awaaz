const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const ASHAWorker = require('../models/ASHAWorker');
const { env } = require('../config/env');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian phone number required'),
  village: z.string().trim().min(2).max(100),
  block: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(60).default('Bihar'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  preferredLanguage: z.enum(['hi', 'bho', 'hinglish', 'en']).default('hi')
}).strict();

const loginSchema = z.object({
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Valid 10-digit phone number required'),
  password: z.string().min(1, 'Password is required')
}).strict();

function signToken(worker) {
  return jwt.sign(
    { sub: worker._id.toString(), phone: worker.phone },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function register(req, res, next) {
  try {
    const input = registerSchema.parse(req.body);
    const existing = await ASHAWorker.findOne({ phone: input.phone });
    if (existing) {
      return res.status(409).json({
        success: false,
        code: 'PHONE_EXISTS',
        message: 'An ASHA worker with this phone number is already registered'
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const worker = await ASHAWorker.create({
      name: input.name,
      phone: input.phone,
      village: input.village,
      block: input.block,
      district: input.district,
      state: input.state,
      passwordHash,
      preferredLanguage: input.preferredLanguage
    });

    const token = signToken(worker);
    return res.status(201).json({
      success: true,
      token,
      worker: worker.toSafeJSON()
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const input = loginSchema.parse(req.body);
    const worker = await ASHAWorker.findOne({ phone: input.phone }).select('+passwordHash');
    if (!worker) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid phone number or password'
      });
    }

    const valid = await bcrypt.compare(input.password, worker.passwordHash);
    if (!valid) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid phone number or password'
      });
    }

    const token = signToken(worker);
    return res.json({
      success: true,
      token,
      worker: worker.toSafeJSON()
    });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res) {
  return res.json({
    success: true,
    worker: req.worker.toSafeJSON()
  });
}

module.exports = { register, login, getMe };
