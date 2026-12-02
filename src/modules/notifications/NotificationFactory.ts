import crypto from "crypto";
import { ValidationError } from "@/domain/errors";
import { INotificationRepository } from "@/domain/repositories";
import { NotificationChannel, NotificationRecord } from "@/domain/types";

export interface NotificationPayload {
  userId: string;
  recipient: string;
  subject: string;
  message: string;
}

/**
 * DESIGN PATTERN (Creational): Factory Method Pattern
 * ---------------------------------------------------------------------------
 * Defines a common `INotifier` product interface and delegates object
 * instantiation to `NotificationFactory.createNotifier(channel)`. Callers
 * such as `BookingService` remain decoupled from concrete delivery classes
 * (`EmailNotifier`, `InAppNotifier`).
 */
export interface INotifier {
  readonly channel: NotificationChannel;
  send(payload: NotificationPayload): Promise<NotificationRecord>;
}

abstract class BaseNotifier implements INotifier {
  public abstract readonly channel: NotificationChannel;

  constructor(protected readonly notificationRepo?: INotificationRepository) {}

  protected abstract formatRecipient(recipient: string): string;

  public async send(payload: NotificationPayload): Promise<NotificationRecord> {
    const record: NotificationRecord = {
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: payload.userId,
      channel: this.channel,
      recipient: this.formatRecipient(payload.recipient),
      subject: payload.subject,
      message: payload.message,
      sentAt: new Date().toISOString(),
    };

    if (this.notificationRepo) {
      return this.notificationRepo.save(record);
    }
    return record;
  }
}

export class EmailNotifier extends BaseNotifier {
  public readonly channel: NotificationChannel = "EMAIL";

  protected formatRecipient(recipient: string): string {
    return recipient.trim().toLowerCase();
  }
}

export class InAppNotifier extends BaseNotifier {
  public readonly channel: NotificationChannel = "IN_APP";

  protected formatRecipient(recipient: string): string {
    return `in-app:${recipient.trim()}`;
  }
}

/**
 * Factory class producing concrete INotifier implementations by channel.
 */
export class NotificationFactory {
  public static createNotifier(
    channel: NotificationChannel,
    notificationRepo?: INotificationRepository
  ): INotifier {
    switch (channel) {
      case "EMAIL":
        return new EmailNotifier(notificationRepo);
      case "IN_APP":
        return new InAppNotifier(notificationRepo);
      default:
        throw new ValidationError(`Unsupported notification channel: '${String(channel)}'.`);
    }
  }
}
