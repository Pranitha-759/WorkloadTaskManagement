import mongoose from 'mongoose';
import { ENV } from './env.js';

export const connectDB = async (): Promise<void> => {
  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Connection lost. Reconnecting...');
  });
  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection event error:', err);
  });
  mongoose.connection.on('reconnected', () => {
    console.log('[MongoDB] Reconnected successfully.');
  });

  try {
    const conn = await mongoose.connect(ENV.MONGODB_URI, {
      maxPoolSize: 50,
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
      heartbeatFrequencyMS: 10000,
    });
    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}/${conn.connection.name}`);
  } catch (error) {
    console.error('[MongoDB] Connection error:', error);
    if (ENV.NODE_ENV === 'production') {
      process.exit(1);
    }
  }
};

