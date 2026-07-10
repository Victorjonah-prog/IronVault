const express = require('express');
const cors    = require('cors');
require('dotenv').config();

const usersRoute = require('./routes/users');
const productsRoute = require('./routes/products');
const ordersRoute = require('./routes/orders');
const app  = express();
const port = process.env.PORT || 3000;
app.use('/api/orders', ordersRoute);

app.use(cors());
app.use(express.json());
app.use('/api/products', productsRoute);


app.use('/api/users', usersRoute);

// Health check
app.get('/', (req, res) => {
  res.json({ message: 'IronVault API is running' });
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});