import { Worker, Job } from 'bullmq';
import { pool } from '../config/database';
import { redisConnection, OutboundMessageJobData } from './messageQueue';

const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v22.0';

/**
 * Worker BullMQ responsável por consumir a fila 'outbound-messages',
 * disparar texto ou Template oficial via WhatsApp Cloud API (Meta) e atualizar o status no PostgreSQL.
 */
export const outboundMessageWorker = new Worker<OutboundMessageJobData>(
  'outbound-messages',
  async (job: Job<OutboundMessageJobData>) => {
    const {
      messageId,
      tenantId,
      contactWaId,
      phoneNumberId,
      accessToken,
      body,
      messageType = 'text',
      templateName = 'hello_world',
      templateLang = 'en_US',
    } = job.data;

    const recipientWaId = contactWaId.replace(/\D/g, '');

    console.log(
      `[WORKER] Processando mensagem #${messageId} (${messageType}) para ${recipientWaId}...`
    );

    const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${phoneNumberId}/messages`;

    const payload =
      messageType === 'template'
        ? {
            messaging_product: 'whatsapp',
            to: recipientWaId,
            type: 'template',
            template: {
              name: templateName,
              language: { code: templateLang },
            },
          }
        : {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipientWaId,
            type: 'text',
            text: {
              preview_url: false,
              body,
            },
          };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!response.ok) {
      const errorMsg =
        data?.error?.message || `Erro HTTP ${response.status} na Graph API da Meta`;
      console.error(`[WORKER] Falha ao enviar mensagem #${messageId}:`, errorMsg);

      await pool.query(
        `UPDATE messages
         SET status = 'failed'
         WHERE id = $1 AND tenant_id = $2`,
        [messageId, tenantId]
      );

      throw new Error(errorMsg);
    }

    const waMessageId = data?.messages?.[0]?.id ?? null;

    await pool.query(
      `UPDATE messages
       SET status = 'sent',
           wa_message_id = COALESCE($1, wa_message_id)
       WHERE id = $2 AND tenant_id = $3`,
      [waMessageId, messageId, tenantId]
    );

    console.log(
      `[WORKER] Mensagem #${messageId} enviada com sucesso! wa_message_id: ${waMessageId}`
    );

    return { waMessageId };
  },
  {
    connection: redisConnection,
    concurrency: 5,
  }
);

outboundMessageWorker.on('failed', (job, err) => {
  console.error(
    `[WORKER] Job #${job?.id} falhou definitivamente:`,
    err.message
  );
});