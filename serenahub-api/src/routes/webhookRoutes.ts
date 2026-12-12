import { Router, Request, Response } from 'express';
import { pool } from '../config/database';

const router = Router();

// Verificação do webhook pela Meta
router.get('/', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const verifyToken =
    process.env.META_WEBHOOK_VERIFY_TOKEN ||
    process.env.WEBHOOK_VERIFY_TOKEN ||
    'serenahub_verify_token_123';

  console.log('[WEBHOOK GET] mode:', mode, '| token recebido:', token);

  if (mode === 'subscribe' && token === verifyToken) {
    console.log('[WEBHOOK GET] Verificação concluída com sucesso.');
    return res.status(200).send(challenge);
  }

  console.warn('[WEBHOOK GET] Falha na verificação do token.');
  return res.status(403).json({ error: 'Token de verificação inválido.' });
});

// Recebimento de eventos/mensagens e status de entrega da Meta
router.post('/', async (req: Request, res: Response) => {
  try {
    const entry = req.body?.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    // 1. Atualiza status de entrega/leitura/erro (sent, delivered, read, failed)
    const statusEvent = value?.statuses?.[0];
    if (statusEvent) {
      const waMessageId: string | undefined = statusEvent.id;
      const newStatus: string | undefined = statusEvent.status;
      const errorDetail = statusEvent.errors?.[0];

      console.log(
        `[WEBHOOK STATUS] wa_message_id=${waMessageId} | status=${newStatus}`,
        errorDetail ? `| erro=${JSON.stringify(errorDetail)}` : ''
      );

      if (waMessageId && newStatus) {
        await pool.query(
          `UPDATE messages
           SET status = $1
           WHERE wa_message_id = $2`,
          [newStatus, waMessageId]
        );
      }

      return res.status(200).json({ received: true, status_updated: newStatus });
    }

    // 2. Processa mensagens recebidas (inbound)
    const message = value?.messages?.[0];
    if (!message) {
      return res.status(200).json({ received: true, ignored: true });
    }

    console.log('[WEBHOOK POST] Nova mensagem recebida da Meta.');

    const phoneNumberId: string | undefined = value?.metadata?.phone_number_id;
    const contactWaId: string | undefined = message?.from;
    const contactName: string | null = value?.contacts?.[0]?.profile?.name ?? null;
    const waMessageId: string | undefined = message?.id;
    const body: string =
      message?.text?.body ??
      message?.interactive?.button_reply?.title ??
      message?.interactive?.list_reply?.title ??
      `[${message?.type || 'media'}]`;

    if (!phoneNumberId || !contactWaId || !body) {
      return res.status(200).json({ received: true, skipped: true });
    }

    // Resolve o tenant pelo phone_number_id da Meta
    const tenantResult = await pool.query(
      'SELECT id, name FROM tenants WHERE whatsapp_phone_number_id = $1',
      [phoneNumberId]
    );

    if (tenantResult.rows.length === 0) {
      return res
        .status(404)
        .json({ error: 'Subconta não encontrada para este phone_number_id.' });
    }

    const tenantId: number = tenantResult.rows[0].id;

    // Cria ou atualiza a conversa isolada por tenant_id
    const conversationResult = await pool.query(
      `INSERT INTO conversations (tenant_id, contact_wa_id, contact_name, last_message_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (tenant_id, contact_wa_id)
       DO UPDATE SET
         contact_name = COALESCE(EXCLUDED.contact_name, conversations.contact_name),
         last_message_at = CURRENT_TIMESTAMP
       RETURNING id`,
      [tenantId, contactWaId, contactName]
    );

    const conversationId: number = conversationResult.rows[0].id;

    // Registra a mensagem recebida (evitando duplicidade por wa_message_id)
    const insertedMessage = await pool.query(
      `INSERT INTO messages (tenant_id, conversation_id, wa_message_id, direction, body, status)
       VALUES ($1, $2, $3, 'inbound', $4, 'received')
       ON CONFLICT (wa_message_id) DO NOTHING
       RETURNING *`,
      [tenantId, conversationId, waMessageId ?? null, body]
    );

    return res.status(201).json({
      received: true,
      tenant_id: tenantId,
      conversation_id: conversationId,
      message: insertedMessage.rows[0] ?? { duplicated: true, wa_message_id: waMessageId },
    });
  } catch (error) {
    console.error('Erro ao processar webhook da Meta:', error);
    return res.status(500).json({ error: 'Erro interno ao processar webhook.' });
  }
});

export default router;