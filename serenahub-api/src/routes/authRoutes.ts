import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { pool } from '../config/database';

const router = Router();

/**
 * Gera hash seguro de senha usando crypto.scrypt (nativo do Node.js, zero dependências).
 */
function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

/**
 * Verifica se a senha informada corresponde ao hash armazenado no banco.
 */
function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derivedKey, 'hex'));
}

/**
 * POST /auth/onboarding
 * Unifica cadastro ('register') e login ('login') persistindo no PostgreSQL.
 */
router.post('/onboarding', async (req: Request, res: Response) => {
  try {
    const {
      mode = 'register',
      name,
      documentType = 'cpf',
      documentNumber = '',
      metaPhone = '',
      email,
      password,
      provider = 'email',
      lgpdAccepted = true,
    } = req.body || {};

    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return res.status(400).json({ error: 'E-mail inválido.' });
    }

    // Busca usuário existente pelo e-mail
    const existingResult = await pool.query(
      'SELECT * FROM users WHERE email = $1 LIMIT 1',
      [normalizedEmail]
    );
    const existingUser = existingResult.rows[0];

    // Fluxo de LOGIN
    if (mode === 'login') {
      if (!existingUser) {
        return res.status(404).json({ error: 'Conta não encontrada para este e-mail.' });
      }

      if (provider === 'email' && password) {
        const valid = verifyPassword(String(password), existingUser.password_hash);
        if (!valid) {
          return res.status(401).json({ error: 'Senha incorreta.' });
        }
      }

      return res.status(200).json({
        authenticated: true,
        user: {
          id: existingUser.id,
          tenant_id: existingUser.tenant_id,
          name: existingUser.name,
          email: existingUser.email,
          document_type: existingUser.document_type,
          document_number: existingUser.document_number,
          meta_phone: existingUser.meta_phone,
          auth_provider: existingUser.auth_provider,
          has_seen_tour: existingUser.has_seen_tour,
        },
      });
    }

    // Fluxo de CADASTRO ('register')
    if (existingUser) {
      return res.status(409).json({
        error: 'Este e-mail já está cadastrado. Use a aba "Já tenho Conta".',
      });
    }

    // Vincula ao primeiro tenant disponível no banco (se houver)
    const defaultTenantRes = await pool.query(
      'SELECT id FROM tenants ORDER BY id ASC LIMIT 1'
    );
    const defaultTenantId: number | null = defaultTenantRes.rows[0]?.id ?? null;

    const rawPassword =
      password && String(password).trim().length >= 6
        ? String(password).trim()
        : crypto.randomBytes(12).toString('hex');

    const passwordHash = hashPassword(rawPassword);

    const insertResult = await pool.query(
      `INSERT INTO users (
        tenant_id,
        name,
        document_type,
        document_number,
        meta_phone,
        email,
        password_hash,
        auth_provider,
        lgpd_accepted_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id, tenant_id, name, email, document_type, document_number, meta_phone, auth_provider, has_seen_tour`,
      [
        defaultTenantId,
        String(name || normalizedEmail.split('@')[0]).trim(),
        String(documentType || 'cpf'),
        String(documentNumber || '').replace(/\D/g, ''),
        String(metaPhone || '').replace(/\D/g, ''),
        normalizedEmail,
        passwordHash,
        String(provider || 'email'),
        lgpdAccepted ? new Date().toISOString() : null,
      ]
    );

    return res.status(201).json({
      authenticated: true,
      user: insertResult.rows[0],
    });
  } catch (error) {
    console.error('[AUTH ONBOARDING] Erro:', error);
    return res.status(500).json({ error: 'Erro interno ao processar autenticação.' });
  }
});

/**
 * PATCH /auth/tour
 * Marca no banco de dados que o usuário concluiu o tour guiado inicial.
 */
router.patch('/tour', async (req: Request, res: Response) => {
  try {
    const { email, hasSeenTour = true } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail) {
      return res.status(400).json({ error: 'E-mail é obrigatório.' });
    }

    await pool.query(
      `UPDATE users
       SET has_seen_tour = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE email = $2`,
      [Boolean(hasSeenTour), normalizedEmail]
    );

    return res.status(200).json({ updated: true, has_seen_tour: Boolean(hasSeenTour) });
  } catch (error) {
    console.error('[AUTH TOUR] Erro:', error);
    return res.status(500).json({ error: 'Erro ao atualizar status do tour.' });
  }
});

export default router;