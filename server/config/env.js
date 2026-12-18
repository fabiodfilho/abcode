import 'dotenv/config';
import { resolve } from 'node:path';

const DEFAULT_DEV_SECRET = 'abcode-local-dev-secret-change-me-before-production';
const KNOWN_INSECURE_SECRETS = new Set([
  DEFAULT_DEV_SECRET,
  'abcode-dev-secret-change-in-production',
  'troque-esta-chave-por-uma-string-longa-e-aleatoria',
  'secret',
  'changeme',
]);

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const port = Number.parseInt(env.PORT || '3000', 10);
  const jwtSecret = env.JWT_SECRET || DEFAULT_DEV_SECRET;

  if (nodeEnv === 'production') {
    if (!env.JWT_SECRET || jwtSecret.length < 32 || KNOWN_INSECURE_SECRETS.has(jwtSecret)) {
      throw new Error(
        '[security] JWT_SECRET ausente ou fraco em produção. Defina uma chave aleatória com pelo menos 32 caracteres no .env.',
      );
    }
  }

  const isWindows = process.platform === 'win32';
  const defaultDbPath = isWindows ? resolve(process.cwd(), 'data', 'abcode.db') : '/app/data/abcode.db';

  return Object.freeze({
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 3000,
    nodeEnv,
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
    cookieName: 'abcode_token',
    cookieSecure: env.COOKIE_SECURE === 'true',
    dbPath: env.DB_PATH || defaultDbPath,
    xpPerLesson: 50,
    adminInitialPassword: env.ADMIN_INITIAL_PASSWORD || 'Admin@123',
    instructorInitialPassword: env.INSTRUCTOR_INITIAL_PASSWORD || 'Prof@123',
    demoInitialPassword: env.DEMO_INITIAL_PASSWORD || 'Aluno@123',
    disableRateLimit: env.DISABLE_RATE_LIMIT === 'true' || nodeEnv === 'test',
  });
}

export const config = loadConfig();
