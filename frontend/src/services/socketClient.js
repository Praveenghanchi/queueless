import { io } from 'socket.io-client';

let socketInstance = null;

/**
 * Returns a shared Socket.IO client configured with credentials and automatic reconnection.
 */
export function getSocketClient() {
  if (!socketInstance) {
    socketInstance = io({
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      autoConnect: true,
    });
  }
  return socketInstance;
}
