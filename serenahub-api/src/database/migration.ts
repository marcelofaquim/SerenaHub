//Isolamento estrito de dados do nosso SaaS

import { pool } from '../config/database';

async function runMigrations() {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        //tabela de Tenants (subcontas / clientes do Saas)
        await client.query(`
            CREATE TABLE IF NOT EXISTS tenants (
            id SERIAL PRIMARY KEY,
            name VARCHAR(150) NOT NULL,
            whatsapp_phone_number_id VARCHAR(100) UNIQUE,
            whatsapp_access_token TEXT,
            created_at TIMESTAMP DEFAULT current_TIMESTAMP
            );
        `);


        // Tabela de Conversas (isolada por tenant_id)
    await client.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id SERIAL PRIMARY KEY,
        tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        contact_wa_id VARCHAR(50) NOT NULL,
        contact_name VARCHAR(150),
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

        await client.query('COMMIT');
        console.log('✅ Migrations executadas com sucesso: Tabela "tenants" pronta.');
    } catch (error) {
      
        await client.query('ROLLBACK');
        console.error('❌ Erro ao executar migrations:', error);
    } finally {
        client.release();
    }
}

runMigrations();