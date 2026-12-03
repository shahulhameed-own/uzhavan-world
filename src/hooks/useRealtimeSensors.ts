import { useEffect, useRef, useState } from 'react';
import type { RealtimeWsEvent } from '../types';

export type WsConnectionState = 'connecting' | 'connected' | 'reconnecting';

export function useRealtimeSensors(onEvent: (event: RealtimeWsEvent) => void): {
  connectionState: WsConnectionState;
  lastEventAt: string | null;
} {
  const [connectionState, setConnectionState] = useState<WsConnectionState>('connecting');
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        socket = new WebSocket(wsUrl);
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        if (!active) return;
        attempt = 0;
        setConnectionState('connected');
      };

      socket.onmessage = (evt) => {
        if (!active) return;
        try {
          const parsed = JSON.parse(String(evt.data)) as RealtimeWsEvent;
          setLastEventAt(
            new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            })
          );
          handlerRef.current(parsed);
        } catch {
          // Ignore invalid JSON frames
        }
      };

      socket.onclose = () => {
        if (!active) return;
        setConnectionState('reconnecting');
        scheduleReconnect();
      };

      socket.onerror = () => {
        // Error will be followed by onclose
      };
    };

    const scheduleReconnect = () => {
      if (!active) return;
      const delayMs = Math.min(12_000, 1200 * Math.pow(1.6, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(connect, delayMs);
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, []);

  return { connectionState, lastEventAt };
}
