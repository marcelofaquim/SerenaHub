import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import tenanRoutes from './routes/tenanRoutes'
import webhookRoutes from './routes/webhookRoutes';
import conversationRoutes from './routes/conversationRoutes';
import './queues/messageWorker';
import authRoutes from './routes/authRoutes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3333;

app.use(express.json());
app.use(cors());
app.use('/webhook', webhookRoutes);
app.use('/webhooks/whatsapp', webhookRoutes)
app.use('/conversations', conversationRoutes);
app.use('/auth', authRoutes);

//Registro das rotas de tenants
app.use(tenanRoutes);

app.get('/health', (req, res) => {
  return res.json({ 
    status: 'online', 
    app: 'SerenaHub API', 
    timestamp: new Date() 
  });
});

app.listen(PORT, () => {
  console.log(`🚀 SerenaHub API rodando na porta ${PORT}`);
});