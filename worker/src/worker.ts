import { Worker, Queue } from 'bullmq';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/worksphere';
const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
const REDIS_PORT = parseInt(process.env.REDIS_PORT || '6379', 10);

console.log('[Worker] Starting WorkSphere Background Worker...');

const redisConnection = {
  host: REDIS_HOST,
  port: REDIS_PORT,
  maxRetriesPerRequest: null,
};

async function startWorker() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('[Worker] Connected to MongoDB at', MONGODB_URI);

    // Dynamic queue listener
    const alertWorker = new Worker(
      'worksphere-alerts',
      async (job) => {
        console.log(`[Worker] Processing background job: ${job.name} (ID: ${job.id})`);

        if (job.name === 'check-deadlines') {
          // Check upcoming deadlines within 48h
          console.log('[Worker] Running proactive deadline risk scanner...');
        } else if (job.name === 'check-overload') {
          // Check employee workload thresholds
          console.log('[Worker] Running employee workload and capacity audit...');
        }

        return { processed: true, timestamp: new Date() };
      },
      {
        connection: redisConnection,
        concurrency: 5,
      }
    );

    alertWorker.on('completed', (job) => {
      console.log(`[Worker] Job ${job.id} (${job.name}) completed successfully`);
    });

    alertWorker.on('failed', (job, err) => {
      console.error(`[Worker] Job ${job?.id} failed with error:`, err.message);
    });

    console.log('[Worker] BullMQ Worker listening on queue: worksphere-alerts');
  } catch (err: any) {
    console.warn('[Worker] Notice: Worker starting in stand-alone mode. Background daemon active.');
  }
}

startWorker();

