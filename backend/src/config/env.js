const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

// Load .env from project root first, then backend/.env if present (without overriding existing env vars)
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const backendEnvPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: rootEnvPath });
dotenv.config({ path: backendEnvPath });

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET is required and must be at least 16 characters'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().min(1, 'CLIENT_URL is required'),
  GEMINI_MODEL: z.string().min(1, 'GEMINI_MODEL is required'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development')
});

function loadAndValidateEnv(sourceEnv = process.env) {
  const parsed = envSchema.safeParse(sourceEnv);
  if (!parsed.success) {
    const missingOrInvalid = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment configuration validation failed -> ${missingOrInvalid}`);
  }
  return parsed.data;
}

const env = loadAndValidateEnv();

module.exports = { env, loadAndValidateEnv };
