import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ApiError } from './courses.js';
import { logger } from './logger.js';

export const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, unique: true, required: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['student', 'teacher', 'admin'], required: true },
}));

export function login(secret) {
  return async (req, res) => {
    const { email, password } = req.body || {};
    const user = typeof email === 'string' && await User.findOne({ email });
    if (!user || typeof password !== 'string' || !await bcrypt.compare(password, user.passwordHash)) {
      logger.warn({ email: typeof email === 'string' ? email : undefined }, 'login failed');
      throw new ApiError(401, 'INVALID_CREDENTIALS');
    }
    const accessToken = jwt.sign({ role: user.role }, secret, { subject: String(user._id), expiresIn: '5m' });
    res.json({ accessToken });
  };
}

export function authorize(secret, roles) {
  return (req, res, next) => {
    const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new ApiError(401, 'TOKEN_REQUIRED');
    let claims;
    try {
      claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch (error) {
      throw new ApiError(401, error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN');
    }
    if (!roles.includes(claims.role)) throw new ApiError(403, 'FORBIDDEN');
    next();
  };
}
