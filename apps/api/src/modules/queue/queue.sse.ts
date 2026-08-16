import type { Response } from 'express';

interface ClientConnection {
  id: string;
  res: Response;
  doctorId?: string;
}

const clients = new Map<string, ClientConnection>();

/** Send heartbeat to all clients every 25 seconds */
setInterval(() => {
  for (const [id, client] of clients.entries()) {
    try {
      client.res.write(`:ping\n\n`);
    } catch {
      clients.delete(id);
    }
  }
}, 25000);

export function addSseClient(clientId: string, res: Response, doctorId?: string): void {
  clients.set(clientId, { id: clientId, res, doctorId });
}

export function removeSseClient(clientId: string): void {
  clients.delete(clientId);
}

export function broadcastQueueUpdate(doctorId: string, eventType: string, data: unknown): void {
  const payload = JSON.stringify({ doctorId, eventType, data, timestamp: new Date().toISOString() });
  const eventMessage = `event: queue_update\ndata: ${payload}\n\n`;

  for (const [id, client] of clients.entries()) {
    if (!client.doctorId || client.doctorId === doctorId) {
      try {
        client.res.write(eventMessage);
      } catch {
        clients.delete(id);
      }
    }
  }
}
