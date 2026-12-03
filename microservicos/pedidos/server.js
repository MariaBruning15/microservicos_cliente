
require('dotenv').config();

const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const express = require('express');
const mongoose = require('mongoose');
const { connect } = require('./db');

const app = express();

app.use(express.json());

const PORT = process.env.PORT || 3002;

const CLIENTES_SERVICE_URL =
  process.env.CLIENTES_SERVICE_URL || 'http://localhost:3003';


const STATUS_VALIDOS = [
  'PENDENTE',
  'PROCESSANDO',
  'ENVIADO',
  'ENTREGUE',
  'CANCELADO'
];


const itemPedidoSchema = new mongoose.Schema(
  {
    produto_id: {
      type: Number,
      required: true
    },

    quantidade: {
      type: Number,
      required: true,
      min: 1
    },

    preco_unitario: {
      type: Number,
      required: true,
      min: 0
    }
  },
  {
    _id: false
  }
);


const pedidoSchema = new mongoose.Schema(
  {
    cliente_id: {
      type: String,
      required: true,
      trim: true
    },

    itens: {
      type: [itemPedidoSchema],
      required: true,
      validate: {
        validator: function (itens) {
          return Array.isArray(itens) && itens.length > 0;
        },
        message: 'O pedido deve possuir pelo menos um item.'
      }
    },

    valor_total: {
      type: Number,
      required: true,
      min: 0
    },

    status: {
      type: String,
      enum: STATUS_VALIDOS,
      default: 'PENDENTE'
    }
  },
  {
    timestamps: {
      createdAt: 'criado_em',
      updatedAt: 'atualizado_em'
    }
  }
);

const Pedido = mongoose.model('Pedido', pedidoSchema);


async function buscarCliente(clienteId) {
  const url =
    `${CLIENTES_SERVICE_URL}/clientes/${encodeURIComponent(clienteId)}`;

  let resposta;

  try {
    resposta = await fetch(url);
  } catch (error) {
    console.error('Falha ao conectar com Clientes:', error.message);

    throw new Error(
      'Não foi possível estabelecer comunicação com o serviço de Clientes.'
    );
  }

  if (resposta.status === 404) {
    return null;
  }

  if (!resposta.ok) {
    const detalhes = await resposta.text();

    console.error(
      'Resposta do serviço Clientes:',
      resposta.status,
      detalhes
    );

    throw new Error(
      `Serviço de Clientes retornou HTTP ${resposta.status}.`
    );
  }

  return await resposta.json();
}


app.get('/pedidos', async (req, res) => {
  try {
    const pedidos = await Pedido.find().sort({ criado_em: -1 });

    return res.status(200).json(pedidos);

  } catch (error) {
    console.error('Erro ao listar pedidos:', error);

    return res.status(500).json({
      error: 'Erro interno ao listar pedidos.',
      detalhes: error.message
    });
  }
});


app.get('/pedidos/:id', async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      error: 'ID do pedido inválido.'
    });
  }

  try {
    const pedido = await Pedido.findById(id);

    if (!pedido) {
      return res.status(404).json({
        error: 'Pedido não encontrado.'
      });
    }

    return res.status(200).json(pedido);

  } catch (error) {
    console.error('Erro ao consultar pedido:', error);

    return res.status(500).json({
      error: 'Erro interno ao consultar pedido.',
      detalhes: error.message
    });
  }
});



app.post('/pedidos', async (req, res) => {
  try {
    const { cliente_id, itens } = req.body || {};


    if (
      !cliente_id ||
      typeof cliente_id !== 'string' ||
      !cliente_id.trim()
    ) {
      return res.status(400).json({
        error: 'O campo cliente_id é obrigatório.'
      });
    }

    const clienteId = cliente_id.trim();

    if (!mongoose.isValidObjectId(clienteId)) {
      return res.status(400).json({
        error: 'O ID do cliente informado é inválido.'
      });
    }


    if (!Array.isArray(itens) || itens.length === 0) {
      return res.status(400).json({
        error: 'O pedido deve possuir pelo menos um item.'
      });
    }

    for (const item of itens) {
      if (
        !Number.isInteger(item.produto_id) ||
        !Number.isInteger(item.quantidade) ||
        item.quantidade < 1 ||
        typeof item.preco_unitario !== 'number' ||
        !Number.isFinite(item.preco_unitario) ||
        item.preco_unitario < 0
      ) {
        return res.status(400).json({
          error: 'Um ou mais itens possuem dados inválidos.'
        });
      }
    }


    const cliente = await buscarCliente(clienteId);

    if (!cliente) {
      return res.status(404).json({
        error: 'Cliente não encontrado.'
      });
    }


    const valorTotal = itens.reduce((total, item) => {
      return total + item.quantidade * item.preco_unitario;
    }, 0);

   
    const novoPedido = await Pedido.create({
      cliente_id: clienteId,
      itens: itens,
      valor_total: Number(valorTotal.toFixed(2)),
      status: 'PENDENTE'
    });

    return res.status(201).json({
      mensagem: 'Pedido criado com sucesso.',
      cliente: {
        _id: cliente._id,
        nome: cliente.nome,
        sobrenome: cliente.sobrenome
      },
      pedido: novoPedido
    });

  } catch (error) {
    console.error('Erro ao criar pedido:', error);

    return res.status(500).json({
      error: 'Erro interno ao processar o pedido.',
      detalhes: error.message
    });
  }
});


connect()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Microserviço de pedidos rodando na porta ${PORT}`);
      console.log(`Serviço Clientes configurado em: ${CLIENTES_SERVICE_URL}`);
    });
  })
  .catch((error) => {
    console.error('Erro ao iniciar o serviço Pedidos:', error.message);
    process.exit(1);
  });
