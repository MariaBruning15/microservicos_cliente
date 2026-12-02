const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connect } = require('./db');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3004;
const PEDIDOS_SERVICE_URL = process.env.PEDIDOS_SERVICE_URL || 'http://pedidos:3002';

const STATUS_VALIDOS = ['PREPARANDO', 'ENVIADO', 'EM_TRANSITO', 'ENTREGUE', 'CANCELADO'];

// Schema e Model da Entrega.
// pedido_id é apenas uma referência lógica a um pedido do serviço de Pedidos.
const entregaSchema = new mongoose.Schema(
  {
    pedido_id: { type: String, required: true, unique: true },
    endereco: { type: String, required: true, trim: true },
    status: { type: String, enum: STATUS_VALIDOS, default: 'PREPARANDO' },
    codigo_rastreio: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

const Entrega = mongoose.model('Entrega', entregaSchema);

const gerarCodigoRastreio = () => 'BR' + crypto.randomBytes(5).toString('hex').toUpperCase();

app.get('/entregas', async (req, res) => {
  try {
    const entregas = await Entrega.find().sort({ createdAt: -1 });
    res.status(200).json(entregas);
  } catch (error) {
    console.error('Erro ao listar entregas:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// Esta rota precisa vir antes de /entregas/:id
app.get('/entregas/pedido/:pedido_id', async (req, res) => {
  const { pedido_id } = req.params;
  try {
    const entrega = await Entrega.findOne({ pedido_id });
    if (!entrega) {
      return res.status(404).json({ error: 'Entrega não encontrada para este pedido' });
    }
    res.status(200).json(entrega);
  } catch (error) {
    console.error('Erro ao consultar entrega por pedido:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

app.get('/entregas/:id', async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'ID da entrega inválido' });
  }

  try {
    const entrega = await Entrega.findById(id);
    if (!entrega) {
      return res.status(404).json({ error: 'Entrega não encontrada' });
    }
    res.status(200).json(entrega);
  } catch (error) {
    console.error('Erro ao consultar entrega por ID:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

app.post('/entregas', async (req, res) => {
  const { pedido_id, endereco } = req.body || {};

  if (pedido_id === undefined || pedido_id === null || !endereco || typeof endereco !== 'string' || !endereco.trim()) {
    return res.status(400).json({
      error: 'Os campos "pedido_id" e "endereco" são obrigatórios.'
    });
  }

  const pedidoId = String(pedido_id).trim();

  // Os pedidos do serviço de Pedidos usam ID numérico
  if (!/^\d+$/.test(pedidoId)) {
    return res.status(400).json({ error: 'O campo "pedido_id" deve ser um número.' });
  }

  try {
    // Valida o pedido exclusivamente pela API do serviço de Pedidos
    const pedidoResponse = await fetch(`${PEDIDOS_SERVICE_URL}/pedidos/${pedidoId}`);

    if (pedidoResponse.status === 404) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }

    if (!pedidoResponse.ok) {
      return res.status(502).json({ error: 'Falha na comunicação com o serviço de Pedidos' });
    }

    const entregaExistente = await Entrega.findOne({ pedido_id: pedidoId });
    if (entregaExistente) {
      return res.status(409).json({ error: 'Já existe uma entrega para este pedido' });
    }

    const novaEntrega = await Entrega.create({
      pedido_id: pedidoId,
      endereco: endereco.trim(),
      status: 'PREPARANDO',
      codigo_rastreio: gerarCodigoRastreio(),
    });

    res.status(201).json(novaEntrega);
  } catch (error) {
    // fetch falha (TypeError) quando o serviço de Pedidos está fora do ar
    if (error instanceof TypeError) {
      console.error('Serviço de Pedidos indisponível:', error);
      return res.status(502).json({ error: 'Falha na comunicação com o serviço de Pedidos' });
    }
    console.error('Erro ao cadastrar entrega:', error);
    res.status(500).json({ error: 'Erro interno ao processar a entrega.' });
  }
});

app.delete('/entregas/:id', async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'ID da entrega inválido' });
  }

  try {
    const entrega = await Entrega.findByIdAndDelete(id);
    if (!entrega) {
      return res.status(404).json({ error: 'Entrega não encontrada' });
    }
    res.status(200).json({ message: 'Entrega removida com sucesso', entrega });
  } catch (error) {
    console.error('Erro ao remover entrega:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

connect()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Microserviço de entregas rodando na porta ${PORT}`);
    });
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
