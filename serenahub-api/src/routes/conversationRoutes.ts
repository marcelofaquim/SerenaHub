import { Router, Request, Response } from 'express';
import { pool } from '../config/database';
import { outboundMessageQueue } from '../queues/messageQueue';

const router = Router();

/**
 * GET /conversations?tenantId=1
 * Lista conversas de uma subconta ordenadas pela última interação.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = Number(req.query.tenantId);
    if (!tenantId) {
      return res.status(400).json({ error: 'tenantId é obrigatório.' });
    }

    const result = await pool.query(
      `SELECT
        c.id,
        c.tenant_id,
        c.contact_wa_id,
        c.contact_name,
        c.contact_avatar_url,
        c.agent_avatar_url,
        c.last_message_at,
        c.created_at,
        m.body AS last_message_body,
        m.direction AS last_message_direction,
        (
          SELECT MAX(m_in.created_at)
          FROM messages m_in
          WHERE m_in.conversation_id = c.id AND m_in.direction = 'inbound'
        ) AS last_inbound_at
      FROM conversations c
      LEFT JOIN LATERAL (
        SELECT body, direction
        FROM messages
        WHERE conversation_id = c.id
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      ) m ON true
      WHERE c.tenant_id = $1
      ORDER BY COALESCE(c.last_message_at, c.created_at) DESC`,
      [tenantId]
    );

    return res.status(200).json({ conversations: result.rows });
  } catch (error) {
    console.error('[CONVERSATIONS GET] Erro:', error);
    return res.status(500).json({ error: 'Erro interno ao listar conversas.' });
  }
});

/**
 * POST /conversations
 * Cria ou recupera uma conversa ativa no PostgreSQL pelo botão "+ Nova".
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      tenantId,
      contactName,
      contactWaId,
      contactAvatarUrl,
      agentAvatarUrl,
    } = req.body || {};

    const cleanTenantId = Number(tenantId);
    const cleanPhone = String(contactWaId || '').replace(/\D/g, '');

    if (!cleanTenantId || cleanPhone.length < 10) {
      return res.status(400).json({
        error: 'tenantId e número de WhatsApp válido (com DDI + DDD) são obrigatórios.',
      });
    }

    const resolvedName = String(contactName || '').trim() || `+${cleanPhone}`;

    const result = await pool.query(
      `INSERT INTO conversations (
        tenant_id,
        contact_wa_id,
        contact_name,
        contact_avatar_url,
        agent_avatar_url,
        last_message_at
      )
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
      ON CONFLICT (tenant_id, contact_wa_id)
      DO UPDATE SET
        contact_name = COALESCE(NULLIF(EXCLUDED.contact_name, ''), conversations.contact_name),
        contact_avatar_url = COALESCE(EXCLUDED.contact_avatar_url, conversations.contact_avatar_url),
        agent_avatar_url = COALESCE(EXCLUDED.agent_avatar_url, conversations.agent_avatar_url),
        last_message_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        cleanTenantId,
        cleanPhone,
        resolvedName,
        contactAvatarUrl || null,
        agentAvatarUrl || null,
      ]
    );

    return res.status(201).json({ conversation: result.rows[0] });
  } catch (error) {
    console.error('[CONVERSATIONS POST] Erro:', error);
    return res.status(500).json({ error: 'Erro interno ao criar conversa.' });
  }
});

/**
 * PATCH /conversations/:id
 * Edita dados do contato (nome, telefone WhatsApp, avatares).
 */
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const conversationId = Number(req.params.id);
    const {
      tenantId,
      contactName,
      contactWaId,
      contactAvatarUrl,
      agentAvatarUrl,
    } = req.body || {};

    const cleanTenantId = Number(tenantId);
    if (!conversationId || !cleanTenantId) {
      return res.status(400).json({ error: 'conversationId e tenantId são obrigatórios.' });
    }

    const cleanPhone =
      contactWaId !== undefined ? String(contactWaId).replace(/\D/g, '') : undefined;

    const result = await pool.query(
      `UPDATE conversations
       SET contact_name = COALESCE($1, contact_name),
           contact_wa_id = COALESCE(NULLIF($2, ''), contact_wa_id),
           contact_avatar_url = COALESCE($3, contact_avatar_url),
           agent_avatar_url = COALESCE($4, agent_avatar_url)
       WHERE id = $5 AND tenant_id = $6
       RETURNING *`,
      [
        contactName !== undefined ? String(contactName).trim() : null,
        cleanPhone ?? null,
        contactAvatarUrl !== undefined ? contactAvatarUrl : null,
        agentAvatarUrl !== undefined ? agentAvatarUrl : null,
        conversationId,
        cleanTenantId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Conversa/contato não encontrado.' });
    }

    return res.status(200).json({ conversation: result.rows[0] });
  } catch (error) {
    console.error('[CONVERSATIONS PATCH] Erro:', error);
    return res.status(500).json({ error: 'Erro ao editar contato.' });
  }
});

/**
 * DELETE /conversations/:id?tenantId=1
 * Exclui definitivamente a conversa, contato e todo o histórico de mensagens (ON DELETE CASCADE).
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const conversationId = Number(req.params.id);
    const tenantId = Number(req.query.tenantId || req.body?.tenantId);

    if (!conversationId || !tenantId) {
      return res.status(400).json({ error: 'conversationId e tenantId são obrigatórios.' });
    }

    const result = await pool.query(
      `DELETE FROM conversations
       WHERE id = $1 AND tenant_id = $2
       RETURNING id`,
      [conversationId, tenantId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Conversa não encontrada.' });
    }

    return res.status(200).json({ deleted: true, id: conversationId });
  } catch (error) {
    console.error('[CONVERSATIONS DELETE] Erro:', error);
    return res.status(500).json({ error: 'Erro ao excluir conversa/contato.' });
  }
});

/**
 * GET /conversations/:id/messages?tenantId=1
 * Lista mensagens de uma conversa específica.
 */
router.get('/:id/messages', async (req: Request, res: Response) => {
  try {
    const conversationId = Number(req.params.id);
    const tenantId = Number(req.query.tenantId);

    if (!conversationId || !tenantId) {
      return res.status(400).json({ error: 'conversationId e tenantId são obrigatórios.' });
    }

    const result = await pool.query(
      `SELECT id, tenant_id, conversation_id, wa_message_id, direction, body, status, created_at
       FROM messages
       WHERE conversation_id = $1 AND tenant_id = $2
       ORDER BY created_at ASC, id ASC`,
      [conversationId, tenantId]
    );

    return res.status(200).json({ messages: result.rows });
  } catch (error) {
    console.error('[MESSAGES GET] Erro:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar mensagens.' });
  }
});

/**
 * POST /conversations/:id/messages
 * Envia mensagem de texto ou Template Meta (para iniciar conversa ativa sem o cliente chamar primeiro).
 */
router.post('/:id/messages', async (req: Request, res: Response) => {
  try {
    const conversationId = Number(req.params.id);
    const {
      tenantId,
      body,
      type = 'text',
      templateName = 'hello_world',
      templateLang = 'en_US',
    } = req.body || {};

    const cleanTenantId = Number(tenantId);
    const messageBody = String(body || '').trim();

    if (!conversationId || !cleanTenantId || !messageBody) {
      return res.status(400).json({
        error: 'conversationId, tenantId e body são obrigatórios.',
      });
    }

    const convRes = await pool.query(
      `SELECT c.id, c.contact_wa_id, t.whatsapp_phone_number_id, t.whatsapp_access_token
       FROM conversations c
       JOIN tenants t ON t.id = c.tenant_id
       WHERE c.id = $1 AND c.tenant_id = $2`,
      [conversationId, cleanTenantId]
    );

    if (convRes.rows.length === 0) {
      return res.status(404).json({ error: 'Conversa ou subconta não encontrada.' });
    }

    const conv = convRes.rows[0];

    const insertRes = await pool.query(
      `INSERT INTO messages (tenant_id, conversation_id, direction, body, status)
       VALUES ($1, $2, 'outbound', $3, 'queued')
       RETURNING *`,
      [cleanTenantId, conversationId, messageBody]
    );

    const savedMessage = insertRes.rows[0];

    await pool.query(
      `UPDATE conversations
       SET last_message_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [conversationId]
    );

    await outboundMessageQueue.add('send-whatsapp-message', {
      messageId: savedMessage.id,
      tenantId: cleanTenantId,
      conversationId,
      contactWaId: conv.contact_wa_id,
      phoneNumberId: conv.whatsapp_phone_number_id,
      accessToken: conv.whatsapp_access_token,
      body: messageBody,
      messageType: type === 'template' ? 'template' : 'text',
      templateName,
      templateLang,
    });

    return res.status(201).json({ message: savedMessage });
  } catch (error) {
    console.error('[MESSAGES POST] Erro:', error);
    return res.status(500).json({ error: 'Erro interno ao enfileirar envio.' });
  }
});

export default router;