const prisma            = require('../config/prisma');
const { cloudinary }    = require('../config/cloudinary');

const getProducts = async (req, res) => {
  try {
    const {
      category, minPrice, maxPrice,
      inStock, search, sort,
      page = 1, limit = 12,
    } = req.query;

    const where = {};
    if (category)           where.category_id = category;
    if (inStock === 'true') where.in_stock     = true;
    if (search) {
      where.OR = [
        { name:  { contains: search } },
        { brand: { contains: search } },
      ];
    }
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = parseFloat(minPrice);
      if (maxPrice) where.price.lte = parseFloat(maxPrice);
    }

    const orderBy = {};
    switch (sort) {
      case 'price-asc':  orderBy.price      = 'asc';  break;
      case 'price-desc': orderBy.price      = 'desc'; break;
      case 'newest':     orderBy.created_at = 'desc'; break;
      case 'rating':     orderBy.rating     = 'desc'; break;
      default:           orderBy.created_at = 'desc';
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const [products, total] = await Promise.all([
      prisma.product.findMany({ where, orderBy, skip, take, include: { category: true } }),
      prisma.product.count({ where }),
    ]);

    res.json({ products, total, page: parseInt(page), totalPages: Math.ceil(total / take) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

const getProductBySlug = async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where:   { slug: req.params.slug },
      include: { category: true },
    });

    if (!product) return res.status(404).json({ message: 'Product not found' });

    res.json({ product });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

const createProduct = async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied' });
  }

  const {
    name, brand, slug, category_id,
    price, original_price, badge,
    in_stock, rating, review_count, description,
  } = req.body;

  if (!name || !brand || !slug || !price) {
    return res.status(400).json({ message: 'name, brand, slug and price are required' });
  }

  try {
    const existing = await prisma.product.findUnique({ where: { slug } });
    if (existing) {
      return res.status(409).json({ message: 'A product with this slug already exists' });
    }

    const imageUrl = req.file ? req.file.path : null;

    const product = await prisma.product.create({
      data: {
        name,
        brand,
        slug,
        category_id:    category_id    ?? null,
        price:          parseFloat(price),
        original_price: original_price ? parseFloat(original_price) : null,
        badge:          badge          ?? null,
        image:          imageUrl,
        in_stock:       in_stock !== undefined ? Boolean(in_stock)  : true,
        rating:         rating         ? parseFloat(rating)         : null,
        review_count:   review_count   ? parseInt(review_count)     : 0,
        description:    description    ?? null,
      },
    });

    res.status(201).json({ message: 'Product created', product });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

const updateProduct = async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied' });
  }

  try {
    const existing = await prisma.product.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!existing) return res.status(404).json({ message: 'Product not found' });

    const {
      name, brand, slug, category_id, price,
      original_price, badge, in_stock,
      rating, review_count, description,
    } = req.body;

    let imageUrl = existing.image;
    if (req.file) {
      if (existing.image) {
        const publicId = existing.image.split('/').slice(-2).join('/').split('.')[0];
        await cloudinary.uploader.destroy(publicId);
      }
      imageUrl = req.file.path;
    }

    const product = await prisma.product.update({
      where: { id: parseInt(req.params.id) },
      data: {
        name,
        brand,
        slug,
        category_id:    category_id    ?? undefined,
        price:          price          ? parseFloat(price)          : undefined,
        original_price: original_price ? parseFloat(original_price) : null,
        badge:          badge          ?? null,
        image:          imageUrl,
        in_stock:       in_stock !== undefined ? Boolean(in_stock)  : undefined,
        rating:         rating         ? parseFloat(rating)         : null,
        review_count:   review_count   ? parseInt(review_count)     : undefined,
        description:    description    ?? undefined,
      },
    });

    res.json({ message: 'Product updated', product });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

const deleteProduct = async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied' });
  }

  try {
    const existing = await prisma.product.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!existing) return res.status(404).json({ message: 'Product not found' });

    if (existing.image) {
      const publicId = existing.image.split('/').slice(-2).join('/').split('.')[0];
      await cloudinary.uploader.destroy(publicId);
    }

    await prisma.product.delete({ where: { id: parseInt(req.params.id) } });

    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = { getProducts, getProductBySlug, createProduct, updateProduct, deleteProduct };