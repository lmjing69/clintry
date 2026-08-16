import type { NotificationChannel } from '@clintry/shared';
import { logger } from '../../core/logger.js';

export interface NotificationPayload {
  id: string;
  userId: string;
  channel: NotificationChannel;
  template: string;
  payload: Record<string, unknown>;
}

export interface NotificationChannelAdapter {
  send(notification: NotificationPayload): Promise<void>;
}

export class InAppChannelAdapter implements NotificationChannelAdapter {
  async send(notification: NotificationPayload): Promise<void> {
    // In-app notifications are persisted in the Notifications table and retrieved by the client via API/polling.
    logger.info(
      { notificationId: notification.id, userId: notification.userId, template: notification.template },
      'In-app notification delivered',
    );
  }
}

class NotificationDispatcher {
  private adapters = new Map<NotificationChannel, NotificationChannelAdapter>();

  constructor() {
    this.registerAdapter('IN_APP', new InAppChannelAdapter());
  }

  registerAdapter(channel: NotificationChannel, adapter: NotificationChannelAdapter): void {
    this.adapters.set(channel, adapter);
  }

  async dispatch(notification: NotificationPayload): Promise<void> {
    const adapter = this.adapters.get(notification.channel);
    if (!adapter) {
      logger.warn(
        { channel: notification.channel, notificationId: notification.id },
        'No adapter registered for channel, defaulting to logger',
      );
      return;
    }
    await adapter.send(notification);
  }
}

export const dispatcher = new NotificationDispatcher();
