const prisma = require('../config/prisma');

// ── Place an order ────────────────────────────────────────────────────────────
const placeOrder = async (req, res) => {
  const {
    items,          // array of { product_id, quantity }
    payment_method,
    address,
    city,
    state,
    phone,
  } = req.body;

  // Validate required fields
  if (!items || items.length === 0) {
    return res.status(400).json({ message: 'Order must have at least one item' });
  }
  if (!payment_method || !address || !city || !state || !phone) {
    return res.status(400).json({ message: 'All delivery details are required' });
  }

  try {
    // 1. Get all products from database to verify they exist and get current prices
    const productIds = items.map((i) => i.product_id);
    const products   = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    // 2. Check all products exist and are in stock
    for (const item of items) {
      const product = products.find((p) => p.id === item.product_id);
      if (!product) {
        return res.status(404).json({ message: `Product ${item.product_id} not found` });
      }
      if (!product.in_stock) {
        return res.status(400).json({ message: `${product.name} is out of stock` });
      }
      if (item.quantity < 1) {
        return res.status(400).json({ message: 'Quantity must be at least 1' });
      }
    }

    // 3. Calculate total price using real database prices (never trust client prices)
    const total_price = items.reduce((total, item) => {
      const product = products.find((p) => p.id === item.product_id);
      return total + parseFloat(product.price) * item.quantity;
    }, 0);

    // 4. Create order and order items in one transaction
    const order = await prisma.$transaction(async (tx) => {
      // Create the order
      const newOrder = await tx.order.create({
        data: {
          user_id: req.user.id,
          total_price,
          payment_method,
          address,
          city,
          state,
          phone,
          items: {
            create: items.map((item) => {
              const product = products.find((p) => p.id === item.product_id);
              return {
                product_id: item.product_id,
                quantity:   item.quantity,
                price:      parseFloat(product.price),
              };
            }),
          },
        },
        include: {
          items: {
            include: { product: true },
          },
        },
      });

      return newOrder;
    });

    res.status(201).json({ message: 'Order placed successfully', order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Get logged in customer's orders ──────────────────────────────────────────
const getMyOrders = async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where:   { user_id: req.user.id },
      orderBy: { created_at: 'desc' },
      include: {
        items: {
          include: { product: true },
        },
      },
    });

    res.json({ orders });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Get single order by ID (customer can only see their own) ──────────────────
const getOrderById = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where:   { id: parseInt(req.params.id) },
      include: {
        items: {
          include: { product: true },
        },
      },
    });

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Customer can only view their own orders
    if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json({ order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Cancel an order (customer can only cancel pending orders) ─────────────────
const cancelOrder = async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Customer can only cancel their own orders
    if (order.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Can only cancel if order is still pending
    if (order.status !== 'pending') {
      return res.status(400).json({
        message: `Cannot cancel order with status "${order.status}". Only pending orders can be cancelled`,
      });
    }

    const updated = await prisma.order.update({
      where: { id: parseInt(req.params.id) },
      data:  { status: 'cancelled' },
    });

    res.json({ message: 'Order cancelled successfully', order: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Admin: get all orders ─────────────────────────────────────────────────────
const getAllOrders = async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied' });
  }

  try {
    const { status, page = 1, limit = 10 } = req.query;

    const where   = {};
    if (status) where.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take,
        include: {
          user:  { select: { id: true, first_name: true, last_name: true, email: true } },
          items: { include: { product: true } },
        },
      }),
      prisma.order.count({ where }),
    ]);

    res.json({ orders, total, page: parseInt(page), totalPages: Math.ceil(total / take) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Admin: update order status ────────────────────────────────────────────────
const updateOrderStatus = async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied' });
  }

  const { status } = req.body;

  const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
  }

  try {
    const order = await prisma.order.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const updated = await prisma.order.update({
      where: { id: parseInt(req.params.id) },
      data:  { status },
      include: {
        user:  { select: { id: true, first_name: true, last_name: true, email: true } },
        items: { include: { product: true } },
      },
    });

    res.json({ message: 'Order status updated', order: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  placeOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
};