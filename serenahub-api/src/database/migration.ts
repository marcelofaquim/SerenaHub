// Isolamento estrito de dados do nosso SaaS

import { pool } from '../config/database';

async function runMigrations() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Tabela de Tenants (subcontas / clientes do SaaS)
    await client.query(`
      CREATE TABLE IF NOT EXISTS tenants (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        whatsapp_phone_number_id VARCHAR(100) UNIQUE,
        whatsapp_access_token TEXT,
        avatar_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Tabela de Conversas (isolada por tenant_id)
    await client.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id SERIAL PRIMARY KEY,
        tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        contact_wa_id VARCHAR(50) NOT NULL,
        contact_name VARCHAR(150),
        contact_avatar_url TEXT,
        agent_avatar_url TEXT,
        last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(tenant_id, contact_wa_id)
      );
    `);

    // Tabela de Mensagens (isolada por tenant_id e conversation_id)
    await client.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        wa_message_id VARCHAR(150) UNIQUE,
        direction VARCHAR(10) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
        body TEXT NOT NULL,
        status VARCHAR(30) DEFAULT 'received',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Tabela de Usuários (Autenticação Real)
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        tenant_id INTEGER REFERENCES tenants(id) ON DELETE SET NULL,
        name VARCHAR(180) NOT NULL,
        document_type VARCHAR(10) NOT NULL DEFAULT 'cpf',
        document_number VARCHAR(20),
        meta_phone VARCHAR(30),
        email VARCHAR(180) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        auth_provider VARCHAR(30) NOT NULL DEFAULT 'email',
        has_seen_tour BOOLEAN NOT NULL DEFAULT FALSE,
        lgpd_accepted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);
    `);

    // Garante colunas opcionais de foto de perfil caso as tabelas já existam no banco
    await client.query(`
      ALTER TABLE tenants
        ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    `);

    await client.query(`
      ALTER TABLE conversations
        ADD COLUMN IF NOT EXISTS contact_avatar_url TEXT,
        ADD COLUMN IF NOT EXISTS agent_avatar_url TEXT;
    `);

    await client.query('COMMIT');
    console.log('✅ Migrations executadas com sucesso: Tabelas "tenants", "conversations", "messages" e "users" prontas.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro ao executar migrations:', error);
  } finally {
    client.release();
  }
}

runMigrations();