import { Router } from 'express';
import { pool } from '../config/database.js';

const router = Router();

// Rota para cadastrar uma nova subconta (Tenant)
router.post('/tenants', async (req, res) => {
  const { name, whatsapp_phone_number_id, whatsapp_access_token } = req.body;

  try {
    const query = `
      INSERT INTO tenants (name, whatsapp_phone_number_id, whatsapp_access_token)
      VALUES ($1, $2, $3)
      RETURNING *;
    `;
    
    const values = [name, whatsapp_phone_number_id, whatsapp_access_token];
    const result = await pool.query(query, values);

    return res.status(201).json({
      message: 'Subconta cadastrada com sucesso!',
      tenant: result.rows[0]
    });
  } catch (error) {
    console.error('Erro ao cadastrar tenant:', error);
    return res.status(500).json({ error: 'Erro interno ao cadastrar subconta.' });
  }
});

// Rota para listar todas as subcontas cadastradas
router.get('/tenants', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, name, whatsapp_phone_number_id, created_at FROM tenants');
    return res.json(result.rows);
  } catch (error) {
    console.error('Erro ao listar tenants:', error);
    return res.status(500).json({ error: 'Erro interno ao listar subcontas.' });
  }
});

export default router;