import { EventEmitter } from 'events';
import { Response } from 'express';

class StoreEventBus extends EventEmitter {}

const bus = new StoreEventBus();
bus.setMaxListeners(100);

export interface RealtimePayload {
  type: string;
  data: Record<string, unknown>;
  timestamp: string;
}

export function emitAdminEvent(type: string, data: Record<string, unknown>): void {
  bus.emit('admin', {
    type,
    data,
    timestamp: new Date().toISOString(),
  } satisfies RealtimePayload);
}

export function emitCustomerEvent(
  userId: string,
  type: string,
  data: Record<string, unknown>
): void {
  bus.emit(`customer:${userId}`, {
    type,
    data,
    timestamp: new Date().toISOString(),
  } satisfies RealtimePayload);
}

export function attachSseStream(res: Response, channel: string): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const onEvent = (payload: RealtimePayload) => {
    res.write(`event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  bus.on(channel, onEvent);

  const heartbeat = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25000);

  res.on('close', () => {
    clearInterval(heartbeat);
    bus.off(channel, onEvent);
  });
}
