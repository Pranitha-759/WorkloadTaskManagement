import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.js';
import { setSocketIOInstance } from '../services/notification.service.js';

export const setupSocketIO = (io: SocketIOServer): void => {
  setSocketIOInstance(io);

  // Authentication middleware for WebSockets
  io.use((socket: Socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
    if (!token) {
      return next(new Error('Authentication token required'));
    }

    try {
      const decoded = jwt.verify(token, ENV.JWT_SECRET) as any;
      (socket as any).user = decoded;
      next();
    } catch (err) {
      next(new Error('Invalid socket authentication token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user;
    if (!user) return;

    console.log(`[Socket.IO] Client connected: ${user.email} (${socket.id})`);

    // Join user's private notification room
    socket.join(`user:${user.id}`);
    socket.join(`org:${user.organizationId}`);

    // Join specific project or task rooms upon request
    socket.on('join:room', (room: string) => {
      socket.join(room);
      console.log(`[Socket.IO] ${user.email} joined room: ${room}`);
    });

    socket.on('leave:room', (room: string) => {
      socket.leave(room);
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${user.email}`);
    });
  });
};

