import dotenv from 'dotenv';
import { Worker, Job } from 'bullmq';
import { pool } from '../config/database.js';
import { redisConnection, OutboundMessageJobData } from '../queues/messageQueue.js';

dotenv.config();

const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v21.0';

async function sendToMetaCloudApi(data: OutboundMessageJobData): Promise<string> {
  const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${data.phoneNumberId}/messages`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${data.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: data.contactWaId,
      type: 'text',
      text: {
        preview_url: false,
        body: data.body,
      },
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, any>;

  if (!response.ok) {
    const errorMsg =
      payload?.error?.message || `Meta API HTTP ${response.status}`;
    throw new Error(errorMsg);
  }

  const waMessageId: string | undefined = payload?.messages?.[0]?.id;
  if (!waMessageId) {
    throw new Error('Meta API respondeu sem messages[0].id.');
  }

  return waMessageId;
}

const worker = new Worker<OutboundMessageJobData>(
  'outbound-messages',
  async (job: Job<OutboundMessageJobData>) => {
    const { messageId, tenantId } = job.data;

    try {
      const waMessageId = await sendToMetaCloudApi(job.data);

      await pool.query(
        `UPDATE messages
         SET status = 'sent', wa_message_id = $1
         WHERE id = $2 AND tenant_id = $3`,
        [waMessageId, messageId, tenantId]
      );

      console.log(`✅ Mensagem ${messageId} enviada (wa_message_id: ${waMessageId})`);
      return { waMessageId };
    } catch (error) {
      const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts || 1);

      if (isLastAttempt) {
        await pool.query(
          `UPDATE messages
           SET status = 'failed'
           WHERE id = $1 AND tenant_id = $2`,
          [messageId, tenantId]
        );
      }

      console.error(
        `❌ Falha ao enviar mensagem ${messageId} (tentativa ${job.attemptsMade + 1}):`,
        error instanceof Error ? error.message : error
      );
      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency: 5,
  }
);

worker.on('ready', () => {
  console.log('🚀 Worker de mensagens outbound pronto e escutando a fila...');
});

worker.on('error', (err) => {
  console.error('Erro no worker BullMQ:', err);
});