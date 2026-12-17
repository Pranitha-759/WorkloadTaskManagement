import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/worksphere',
  REDIS_HOST: process.env.REDIS_HOST || '127.0.0.1',
  REDIS_PORT: parseInt(process.env.REDIS_PORT || '6379', 10),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || undefined,
  JWT_SECRET: process.env.JWT_SECRET || 'worksphere_super_secret_jwt_key_enterprise_2026_998877',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'worksphere_refresh_secret_key_enterprise_2026_112233',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
  STANDARD_DAILY_HOURS: parseFloat(process.env.STANDARD_DAILY_HOURS || '8.5'),
  STANDARD_WEEKLY_DAYS: parseInt(process.env.STANDARD_WEEKLY_DAYS || '6', 10),
  OVERLOAD_THRESHOLD: parseInt(process.env.OVERLOAD_THRESHOLD || '100', 10),
  BALANCED_THRESHOLD_LOW: parseInt(process.env.BALANCED_THRESHOLD_LOW || '70', 10),
  BALANCED_THRESHOLD_HIGH: parseInt(process.env.BALANCED_THRESHOLD_HIGH || '89', 10),
  NEAR_CAPACITY_THRESHOLD: parseInt(process.env.NEAR_CAPACITY_THRESHOLD || '90', 10),
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  GOOGLE_CLIENT_SECRET: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  GOOGLE_CALLBACK_URL: (process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/v1/auth/google/callback').trim(),
  EMAIL_WEBHOOK_URL: (process.env.EMAIL_WEBHOOK_URL || '').trim(),
  EMAIL_WEBHOOK_SECRET: (process.env.EMAIL_WEBHOOK_SECRET || '').trim(),
};

