const { PrismaClient } = require('@prisma/client');
const express = require('express');

const prisma = new PrismaClient();
const app = express();

app.get('/orders', async (req, res) => {
  res.json(await prisma.order.findMany({ take: 50 }));
});

app.listen(3000);
