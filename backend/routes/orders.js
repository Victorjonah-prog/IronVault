const express = require('express');
const protect = require('../middleware/auth');
const {
  placeOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
} = require('../controllers/orderController');

const router = express.Router();

router.post('/',                protect, placeOrder);         // place order
router.get('/my-orders',        protect, getMyOrders);        // get my orders
router.get('/all',              protect, getAllOrders);        // admin: get all orders
router.get('/:id',              protect, getOrderById);       // get single order
router.put('/:id/cancel',       protect, cancelOrder);        // cancel order
router.put('/:id/status',       protect, updateOrderStatus);  // admin: update status

module.exports = router;