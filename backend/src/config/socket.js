const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('./environment');

let ioInstance = null;

/**
 * Initialize Socket.IO with JWT authentication and business room isolation.
 */
function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.frontendUrl,
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) return next(new Error('Authentication required'));
      const payload = jwt.verify(token, env.jwt.accessSecret);
      socket.user = payload;
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    if (socket.user?.businessId) {
      socket.join(`business:${socket.user.businessId}`);
    }
    if (socket.user?.sub) {
      socket.join(`user:${socket.user.sub}`);
    }

    socket.on('join:business', (businessId) => {
      if (Number(businessId) === Number(socket.user?.businessId)) {
        socket.join(`business:${businessId}`);
      }
    });

    socket.on('disconnect', () => {});
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitBusinessEvent(businessId, event, payload) {
  if (ioInstance && businessId) {
    ioInstance.to(`business:${businessId}`).emit(event, payload);
  }
}

module.exports = { initSocket, getIO, emitBusinessEvent };

