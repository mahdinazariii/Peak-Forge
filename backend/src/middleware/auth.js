const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { dbAsync } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'peak_forge_super_secret_jwt_key_2026';

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      tier: user.tier || 'free',
      jti: crypto.randomUUID(),
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function revokeToken(token, expSeconds) {
  const expiresAt = expSeconds
    ? new Date(expSeconds * 1000).toISOString()
    : new Date(Date.now() + 7 * 86400000).toISOString();
  await dbAsync.run(
    'INSERT OR IGNORE INTO revoked_tokens (token_hash, expires_at) VALUES (?, ?)',
    [hashToken(token), expiresAt]
  );
}

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'دسترسی غیرمجاز. لطفاً ابتدا وارد حساب شوید.' });
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'توکن نامعتبر یا منقضی شده است.' });
  }

  try {
    const revoked = await dbAsync.get(
      'SELECT token_hash FROM revoked_tokens WHERE token_hash = ?',
      [hashToken(token)]
    );
    if (revoked) {
      return res.status(401).json({ error: 'نشست شما خاتمه یافته است. لطفاً دوباره وارد شوید.' });
    }

    // Load live role/tier from DB so upgrades or account changes apply immediately
    const liveUser = await dbAsync.get(
      'SELECT id, email, role, tier FROM users WHERE id = ?',
      [decoded.id]
    );
    if (!liveUser) {
      return res.status(401).json({ error: 'حساب کاربری یافت نشد.' });
    }

    req.user = liveUser;
    req.token = token;
    req.tokenExp = decoded.exp;
    next();
  } catch (err) {
    console.error('Auth middleware DB error:', err);
    return res.status(500).json({ error: 'خطای سرور در بررسی دسترسی.' });
  }
}

module.exports = {
  JWT_SECRET,
  generateToken,
  revokeToken,
  hashToken,
  authMiddleware,
};
