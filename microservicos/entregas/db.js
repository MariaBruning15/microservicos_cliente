const mongoose = require('mongoose');

// Conecta ao MongoDB usando a variável de ambiente DATABASE_URL.
// Tenta algumas vezes, pois o Mongo pode demorar a ficar pronto no Docker Compose.
const connect = async () => {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error('Variável de ambiente DATABASE_URL não definida.');
  }

  const maxTentativas = 10;
  for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
    try {
      await mongoose.connect(url);
      console.log('Conectado ao MongoDB.');
      return;
    } catch (err) {
      console.error(`Falha ao conectar no MongoDB (tentativa ${tentativa}/${maxTentativas}): ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  throw new Error('Não foi possível conectar ao MongoDB.');
};

module.exports = { connect };
