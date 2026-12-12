import { Worker, Job } from 'bullmq';
import { pool } from '../config/database';
import { redisConnection, OutboundMessageJobData } from './messageQueue';

const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v22.0';

/**
 * Normaliza números brasileiros (55 + DDD + 9 + 8 dígitos -> 55 + DDD + 8 dígitos)
 * para contornar a indexação legada de JID da Meta Cloud API no Brasil.
 */
function normalizeBrazilWaId(waId: string): string {
  const digits = waId.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length === 13 && digits[4] === '9') {
    return `${digits.slice(0, 4)}${digits.slice(5)}`;
  }
  return digits;
}

/**
 * Worker BullMQ responsável por consumir a fila 'outbound-messages',
 * disparar a mensagem via WhatsApp Cloud API (Meta) e atualizar o status no PostgreSQL.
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
    } = job.data;

    const recipientWaId = normalizeBrazilWaId(contactWaId);

    console.log(
      `[WORKER] Processando mensagem #${messageId} (tenant #${tenantId}) para ${recipientWaId} (original: ${contactWaId})...`
    );

    const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${phoneNumberId}/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientWaId,
        type: 'text',
        text: {
          preview_url: false,
          body,
        },
      }),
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