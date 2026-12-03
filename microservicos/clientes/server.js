
require('dotenv').config();

const dns = require('dns');

dns.setServers(['8.8.8.8', '8.8.4.4']);

const express = require('express');
const mongoose = require('mongoose');
const { connect } = require('./db');

const app = express();

app.use(express.json());

const PORT = process.env.PORT || 3003;


const clienteSchema = new mongoose.Schema(
  {
    nome: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    sobrenome: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    telefone: {
      type: String,
      default: null,
      trim: true,
      maxlength: 20
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 150
    }
  },
  {
    timestamps: true
  }
);

const Cliente = mongoose.model('Cliente', clienteSchema);


app.get('/clientes', async (req, res) => {
  try {
    const clientes = await Cliente.find().sort({ createdAt: 1 });

    return res.status(200).json(clientes);

  } catch (error) {
    console.error('Erro ao listar clientes:', error);

    return res.status(500).json({
      error: 'Erro interno do servidor'
    });
  }
});


app.get('/clientes/:id', async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      error: 'ID do cliente inválido'
    });
  }

  try {
    const cliente = await Cliente.findById(id);

    if (!cliente) {
      return res.status(404).json({
        error: 'Cliente não encontrado'
      });
    }

    return res.status(200).json(cliente);

  } catch (error) {
    console.error('Erro ao consultar cliente por ID:', error);

    return res.status(500).json({
      error: 'Erro interno do servidor'
    });
  }
});


app.post('/clientes', async (req, res) => {
  const { nome, sobrenome, telefone, email } = req.body || {};

  // Validação dos campos obrigatórios
  if (
    !nome ||
    typeof nome !== 'string' ||
    !nome.trim() ||
    !sobrenome ||
    typeof sobrenome !== 'string' ||
    !sobrenome.trim() ||
    !email ||
    typeof email !== 'string' ||
    !email.trim()
  ) {
    return res.status(400).json({
      error: 'Os campos "nome", "sobrenome" e "email" são obrigatórios.'
    });
  }

  try {
    const novoCliente = await Cliente.create({
      nome: nome.trim(),
      sobrenome: sobrenome.trim(),
      telefone: telefone ? String(telefone).trim() : null,
      email: email.trim().toLowerCase()
    });

    return res.status(201).json(novoCliente);

  } catch (error) {
    // E-mail duplicado
    if (error.code === 11000) {
      return res.status(409).json({
        error: 'E-mail já cadastrado'
      });
    }

    console.error('Erro ao cadastrar cliente:', error);

    return res.status(500).json({
      error: 'Erro interno do servidor'
    });
  }
});


connect()
  .then(() => {
    app.listen(PORT, () => {
      console.log('Conectado ao MongoDB.');
      console.log(`Microserviço de clientes rodando na porta ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Erro ao iniciar o serviço Clientes:', error.message);
    process.exit(1);
  });
