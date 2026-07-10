const express  = require('express');
const protect  = require('../middleware/auth');
const { upload } = require('../config/cloudinary');
const {
  getProducts, getProductBySlug,
  createProduct, updateProduct, deleteProduct,
} = require('../controllers/productController');

const router = express.Router();

router.get('/',      getProducts);
router.get('/:slug', getProductBySlug);
router.post('/',     protect, upload.single('image'), createProduct);
router.put('/:id',   protect, upload.single('image'), updateProduct);
router.delete('/:id',protect, deleteProduct);

module.exports = router;