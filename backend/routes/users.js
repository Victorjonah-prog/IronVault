const express  = require('express');
const protect  = require('../middleware/auth');
const {
  register, login, getProfile,
  updateProfile, deleteOwnAccount, deleteUserById,
} = require('../controllers/userController');

const router = express.Router();

router.post('/register',    register);
router.post('/login',       login);
router.get('/profile',      protect, getProfile);
router.put('/profile',      protect, updateProfile);
router.delete('/delete',    protect, deleteOwnAccount);
router.delete('/:id',       protect, deleteUserById);

module.exports = router;