import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'fs';
import { gzipSync } from 'zlib';
import path from 'path';
import { fileURLToPath } from 'url';

import { ENV } from './config/env.js';
import { connectDB } from './config/db.js';
import apiRoutes from './routes/index.js';
import { errorHandler } from './middleware/error.middleware.js';
import { setupSocketIO } from './sockets/socket.js';
import { AlertService } from './services/alert.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, callback) => {
      // Allow local development ports and matching origins
      callback(null, true);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});
setupSocketIO(io);

// Security & Middlewares
app.use(
  helmet({
    contentSecurityPolicy: false, // Allow Swagger UI inline scripts
  })
);

app.use(
  cors({
    origin: (origin, callback) => callback(null, true),
    credentials: true,
  })
);

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

if (ENV.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Rate limiter for API
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

// Swagger Documentation
try {
  const swaggerDocument = JSON.parse(
    readFileSync(path.join(__dirname, 'docs', 'swagger.json'), 'utf-8')
  );
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
  console.log('[Swagger] Docs mounted at /api/docs');
} catch (err) {
  console.warn('[Swagger] Failed to load swagger.json, skipping swagger mount');
}

// Health Check
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'WorkSphere Backend API',
    environment: ENV.NODE_ENV,
  });
});

// Lightweight Gzip compression for JSON API payloads > 1 KB
app.use('/api/v1', (req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip')) {
    next();
    return;
  }
  const origJson = res.json.bind(res);
  res.json = ((body: any) => {
    try {
      const jsonStr = JSON.stringify(body);
      if (jsonStr && jsonStr.length > 1024 && !res.headersSent) {
        const gz = gzipSync(Buffer.from(jsonStr, 'utf-8'));
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Length', String(gz.length));
        return res.send(gz);
      }
    } catch {
      // Fallback to uncompressed json
    }
    return origJson(body);
  }) as any;
  next();
});

// Mount Versioned API Routes
app.use('/api/v1', apiRoutes);

// Global Error Handler
app.use(errorHandler);

// Start Server
if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  connectDB().then(() => {
    server.listen(ENV.PORT, '0.0.0.0', () => {
      console.log(`[WorkSphere API] Server listening on http://localhost:${ENV.PORT}`);
      console.log(`[WorkSphere API] REST routes available at http://localhost:${ENV.PORT}/api/v1`);
      console.log(`[WorkSphere API] API Documentation at http://localhost:${ENV.PORT}/api/docs`);

      // Automated proactive workload and deadline risk scanner (runs every 10 minutes)
      const TEN_MINUTES = 10 * 60 * 1000;
      setInterval(() => {
        AlertService.scanAndGenerateAlerts().catch((err) => {
          console.warn('[AlertScanner] Automated scan warning:', err.message);
        });
      }, TEN_MINUTES);
    });
  });
}

export { app, server };

