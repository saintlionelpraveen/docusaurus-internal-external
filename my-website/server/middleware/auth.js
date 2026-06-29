const jwt = require('jsonwebtoken');
const { getDb } = require('../config/database');

/**
 * Generate an access token (short-lived).
 */
function generateAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      github_pat: user.github_pat ? true : false,
      provider: user.provider,
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRY || '15m' }
  );
}

/**
 * Generate a refresh token (long-lived) and store it in the database.
 */
function generateRefreshToken(user, family = null) {
  const { v4: uuidv4 } = require('uuid');
  const tokenFamily = family || uuidv4();
  const token = jwt.sign(
    { id: user.id, family: tokenFamily, jti: uuidv4() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRY || '7d' }
  );

  const db = getDb();
  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (user_id, token, family, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(user.id, token, tokenFamily, expiresAt);

  return { token, family: tokenFamily };
}

/**
 * Middleware to verify JWT access token.
 * Attaches decoded user to req.user on success.
 */
function verifyAccessToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'No access token provided',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

    const db = getDb();
    const user = db
      .prepare('SELECT id, username, email, role, status, is_active, github_pat, display_name, provider FROM users WHERE id = ?')
      .get(decoded.id);

    if (!user || !user.is_active || user.status === 'rejected') {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User account not found, deactivated, or rejected',
      });
    }

    // Use live DB values instead of stale JWT claims
    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      github_pat: !!user.github_pat,
      displayName: user.display_name,
      provider: user.provider,
    };
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'TokenExpired',
        message: 'Access token has expired',
      });
    }
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid access token',
    });
  }
}

/**
 * Middleware to require a specific role.
 * Must be used after verifyAccessToken.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Required role: ${roles.join(' or ')}`,
      });
    }

    next();
  };
}

/**
 * Middleware to require the user to be approved.
 * Must be used after verifyAccessToken.
 */
function requireApproved(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required',
    });
  }

  if (req.user.status !== 'approved' && req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Account is pending administrator approval',
    });
  }

  next();
}

/**
 * Log an action to the audit log.
 */
function logAudit(userId, action, details, req) {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_log (user_id, action, details, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      userId,
      action,
      typeof details === 'object' ? JSON.stringify(details) : details,
      req?.ip || req?.connection?.remoteAddress || 'unknown',
      req?.headers?.['user-agent'] || 'unknown'
    );
  } catch (error) {
    console.error('Failed to write audit log:', error.message);
  }
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  requireRole,
  requireApproved,
  logAudit,
};
