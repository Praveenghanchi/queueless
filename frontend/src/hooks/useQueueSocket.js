import { useEffect, useRef, useState } from 'react';
import { getSocketClient } from '../services/socketClient';

const QUEUE_EVENTS = [
  'queue:updated',
  'token:created',
  'token:called',
  'token:completed',
  'queue:paused',
  'queue:resumed',
  'wait:updated',
];

/**
 * Subscribes to a scoped Socket.IO room and enforces auto-resync on connect/reconnect
 * and browser visibility/online recovery for patchy mobile networks.
 *
 * @param {object} options
 * @param {'business' | 'staffQueue' | 'display' | 'publicBusiness' | 'tokenTracking' | null} options.roomType
 * @param {object} [options.roomParams]
 * @param {() => void} [options.onResync]
 * @param {(eventName: string, payload: any) => void} [options.onEvent]
 */
export function useQueueSocket({ roomType, roomParams, onResync, onEvent }) {
  const [connected, setConnected] = useState(false);

  const onResyncRef = useRef(onResync);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onResyncRef.current = onResync;
  }, [onResync]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const serializedParams = JSON.stringify(roomParams || {});

  useEffect(() => {
    if (!roomType) return undefined;

    const params = JSON.parse(serializedParams);
    const socket = getSocketClient();

    const joinRoom = () => {
      if (roomType === 'business') {
        socket.emit('join:business');
      } else if (roomType === 'staffQueue' && params.queueId) {
        socket.emit('join:staff-queue', { queueId: params.queueId });
      } else if (roomType === 'display' && params.queueId) {
        socket.emit('join:display', { queueId: params.queueId });
      } else if (roomType === 'publicBusiness' && params.slug) {
        socket.emit('join:public-business', { slug: params.slug });
      } else if (roomType === 'tokenTracking' && params.trackingToken) {
        socket.emit('join:token', { trackingToken: params.trackingToken });
      }
    };

    const leaveRoom = () => {
      if (roomType === 'staffQueue' && params.queueId) {
        socket.emit('leave:staff-queue', { queueId: params.queueId });
      } else if (roomType === 'display' && params.queueId) {
        socket.emit('leave:display', { queueId: params.queueId });
      } else if (roomType === 'publicBusiness' && params.slug) {
        socket.emit('leave:public-business', { slug: params.slug });
      } else if (roomType === 'tokenTracking' && params.trackingToken) {
        socket.emit('leave:token', { trackingToken: params.trackingToken });
      }
    };

    const handleConnect = () => {
      setConnected(true);
      joinRoom();
      // Auto-resync via REST API on every initial connect & reconnect
      onResyncRef.current?.();
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const eventHandlers = QUEUE_EVENTS.map((eventName) => {
      const handler = (payload) => {
        onEventRef.current?.(eventName, payload);
      };
      socket.on(eventName, handler);
      return [eventName, handler];
    });

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    if (socket.connected) {
      handleConnect();
    } else {
      setConnected(false);
    }

    const handleOnlineOrVisible = () => {
      if (document.visibilityState === 'visible' || navigator.onLine) {
        onResyncRef.current?.();
      }
    };
    window.addEventListener('online', handleOnlineOrVisible);
    document.addEventListener('visibilitychange', handleOnlineOrVisible);

    return () => {
      leaveRoom();
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      for (const [eventName, handler] of eventHandlers) {
        socket.off(eventName, handler);
      }
      window.removeEventListener('online', handleOnlineOrVisible);
      document.removeEventListener('visibilitychange', handleOnlineOrVisible);
    };
  }, [roomType, serializedParams]);

  return { connected };
}
