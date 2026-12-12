import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

const redisUrl = process.env.REDIS_URL?.trim();
const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = Number(process.env.REDIS_PORT || 6380);

export const redisConnection = redisUrl
  ? new Redis(redisUrl, {
      maxRetriesPerRequest: null, // exigido pelo BullMQ
    })
  : new Redis({
      host: redisHost,
      port: redisPort,
      maxRetriesPerRequest: null, // exigido pelo BullMQ
    });

export interface OutboundMessageJobData {
  messageId: number;
  tenantId: number;
  conversationId: number;
  contactWaId: string;
  phoneNumberId: string;
  accessToken: string;
  body: string;
  messageType?: 'text' | 'template';
  templateName?: string;
  templateLang?: string;
}

export const outboundMessageQueue = new Queue<OutboundMessageJobData>('outbound-messages', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100,
    removeOnFail: 200,
  },
});