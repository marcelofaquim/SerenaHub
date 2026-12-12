import { Router, Request, Response } from 'express';
import { pool } from '../config/database';
import { outboundMessageQueue } from '../queues/messageQueue';

const router = Router();

// Listar conversas isoladas por tenant_id
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = Number(req.query.tenantId);

    if (!tenantId || Number.isNaN(tenantId)) {
      return res.status(400).json({ error: 'Parâmetro tenantId é obrigatório.' });
    }

    const result = await pool.query(
      `SELECT
         c.id,
         c.tenant_id,
         c.contact_wa_id,
         c.contact_name,
         c.last_message_at,
         c.created_at,
         m.body AS last_message_body,
         m.direction AS last_message_direction
       FROM conversations c
       LEFT JOIN LATERAL (
         SELECT body, direction
         FROM messages
         WHERE conversation_id = c.id AND tenant_id = c.tenant_id
         ORDER BY created_at DESC, id DESC
         LIMIT 1
       ) m ON true
       WHERE c.tenant_id = $1
       ORDER BY c.last_message_at DESC, c.id DESC`,
      [tenantId]
    );

    return res.status(200).json({ conversations: result.rows });
  } catch (error) {
    console.error('Erro ao listar conversas:', error);
    return res.status(500).json({ error: 'Erro interno ao listar conversas.' });
  }
});

// Listar mensagens de uma conversa filtrando por tenant_id
router.get('/:id/messages', async (req: Request, res: Response) => {
  try {
    const conversationId = Number(req.params.id);
    const tenantId = Number(req.query.tenantId);

    if (!conversationId || Number.isNaN(conversationId)) {
      return res.status(400).json({ error: 'ID da conversa inválido.' });
    }

    if (!tenantId || Number.isNaN(tenantId)) {
      return res.status(400).json({ error: 'Parâmetro tenantId é obrigatório.' });
    }

    const convCheck = await pool.query(
      'SELECT id FROM conversations WHERE id = $1 AND tenant_id = $2',
      [conversationId, tenantId]
    );

    if (convCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Conversa não encontrada para este tenant.' });
    }

    const messagesResult = await pool.query(
      `SELECT id, tenant_id, conversation_id, wa_message_id, direction, body, status, created_at
       FROM messages
       WHERE conversation_id = $1 AND tenant_id = $2
       ORDER BY created_at ASC, id ASC`,
      [conversationId, tenantId]
    );

    return res.status(200).json({ messages: messagesResult.rows });
  } catch (error) {
    console.error('Erro ao listar mensagens:', error);
    return res.status(500).json({ error: 'Erro interno ao listar mensagens.' });
  }
});

// Enviar (registrar e enfileirar) mensagem outbound na conversa
router.post('/:id/messages', async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const conversationId = Number(req.params.id);
    const tenantId = Number(req.body?.tenantId);
    const body: string | undefined = req.body?.body?.trim();

    if (!conversationId || Number.isNaN(conversationId)) {
      return res.status(400).json({ error: 'ID da conversa inválido.' });
    }

    if (!tenantId || Number.isNaN(tenantId)) {
      return res.status(400).json({ error: 'Campo tenantId é obrigatório.' });
    }

    if (!body) {
      return res.status(400).json({ error: 'Campo body é obrigatório.' });
    }

    await client.query('BEGIN');

    // Busca conversa e credenciais do tenant para envio via Meta Cloud API
    const convResult = await client.query(
      `SELECT c.id, c.contact_wa_id, t.whatsapp_phone_number_id, t.whatsapp_access_token
       FROM conversations c
       JOIN tenants t ON t.id = c.tenant_id
       WHERE c.id = $1 AND c.tenant_id = $2`,
      [conversationId, tenantId]
    );

    if (convResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Conversa não encontrada para este tenant.' });
    }

    const inserted = await client.query(
      `INSERT INTO messages (tenant_id, conversation_id, direction, body, status)
       VALUES ($1, $2, 'outbound', $3, 'queued')
       RETURNING *`,
      [tenantId, conversationId, body]
    );

    await client.query(
      'UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = $1 AND tenant_id = $2',
      [conversationId, tenantId]
    );

    await client.query('COMMIT');

    const createdMessage = inserted.rows[0];
    const contactWaId: string = convResult.rows[0].contact_wa_id;
    const phoneNumberId: string | null = convResult.rows[0].whatsapp_phone_number_id;
    const accessToken: string | null = convResult.rows[0].whatsapp_access_token;

    const hasCredentials = Boolean(phoneNumberId && accessToken);

    if (hasCredentials) {
      await outboundMessageQueue.add('send-whatsapp-message', {
        messageId: createdMessage.id,
        tenantId,
        conversationId,
        contactWaId,
        phoneNumberId: phoneNumberId!,
        accessToken: accessToken!,
        body,
      });
    }

    return res.status(201).json({
      message: createdMessage,
      delivery: {
        mode: hasCredentials ? 'bullmq_queued' : 'missing_credentials',
        contact_wa_id: contactWaId,
      },
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Erro ao enviar mensagem:', error);
    return res.status(500).json({ error: 'Erro interno ao enviar mensagem.' });
  } finally {
    client.release();
  }
});

export default router;