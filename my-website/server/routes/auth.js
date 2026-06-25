const express = require('express');
const passport = require('passport');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const router = express.Router();

const { getDb } = require('../config/database');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  requireRole,
  logAudit,
} = require('../middleware/auth');
const { authRateLimit, refreshRateLimit } = require('../middleware/rateLimit');

// ------------------------------------------------------------------
// POST /api/auth/login — Local username/password login
// ------------------------------------------------------------------
router.post('/login', authRateLimit, (req, res, next) => {
  passport.authenticate('local', { session: false }, (err, user, info) => {
    if (err) {
      console.error('Login error:', err);
      return res.status(500).json({
        error: 'ServerError',
        message: 'Internal server error',
      });
    }

    if (!user) {
      logAudit(null, 'LOGIN_FAILED', { username: req.body.username }, req);
      return res.status(401).json({
        error: 'AuthFailed',
        message: info?.message || 'Invalid credentials',
      });
    }

    const accessToken = generateAccessToken(user);
    const refreshData = generateRefreshToken(user);

    logAudit(user.id, 'LOGIN_SUCCESS', { provider: 'local' }, req);

    return res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        status: user.status,
        displayName: user.display_name,
        avatarUrl: user.avatar_url,
        provider: user.provider,
      },
      accessToken,
      refreshToken: refreshData.token,
    });
  })(req, res, next);
});

// ------------------------------------------------------------------
// POST /api/auth/refresh — Refresh access token using refresh token
// Uses token rotation: old refresh token is revoked, new one issued
// ------------------------------------------------------------------
router.post('/refresh', refreshRateLimit, (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({
      error: 'BadRequest',
      message: 'Refresh token is required',
    });
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const db = getDb();

    // Find the refresh token in the database
    const storedToken = db
      .prepare(
        'SELECT * FROM refresh_tokens WHERE token = ? AND is_revoked = 0'
      )
      .get(refreshToken);

    if (!storedToken) {
      // Token reuse detected — revoke entire family
      if (decoded.family) {
        db.prepare(
          'UPDATE refresh_tokens SET is_revoked = 1 WHERE family = ?'
        ).run(decoded.family);
        logAudit(
          decoded.id,
          'TOKEN_REUSE_DETECTED',
          { family: decoded.family },
          req
        );
      }
      return res.status(401).json({
        error: 'TokenRevoked',
        message: 'Refresh token has been revoked. Please login again.',
      });
    }

    // Check expiry
    if (new Date(storedToken.expires_at) < new Date()) {
      return res.status(401).json({
        error: 'TokenExpired',
        message: 'Refresh token has expired. Please login again.',
      });
    }

    // Get user
    const user = db
      .prepare('SELECT * FROM users WHERE id = ? AND is_active = 1')
      .get(storedToken.user_id);

    if (!user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'User not found or deactivated',
      });
    }

    // Revoke the old refresh token (rotation)
    db.prepare('UPDATE refresh_tokens SET is_revoked = 1 WHERE id = ?').run(
      storedToken.id
    );

    // Issue new tokens
    const newAccessToken = generateAccessToken(user);
    const newRefreshData = generateRefreshToken(user, storedToken.family);

    return res.json({
      success: true,
      accessToken: newAccessToken,
      refreshToken: newRefreshData.token,
    });
  } catch (error) {
    if (
      error.name === 'TokenExpiredError' ||
      error.name === 'JsonWebTokenError'
    ) {
      return res.status(401).json({
        error: 'TokenInvalid',
        message: 'Invalid refresh token. Please login again.',
      });
    }
    console.error('Refresh error:', error);
    return res.status(500).json({
      error: 'ServerError',
      message: 'Internal server error',
    });
  }
});

// ------------------------------------------------------------------
// POST /api/auth/logout — Revoke refresh token
// ------------------------------------------------------------------
router.post('/logout', (req, res) => {
  const { refreshToken } = req.body;

  if (refreshToken) {
    try {
      const db = getDb();
      const decoded = jwt.verify(
        refreshToken,
        process.env.JWT_REFRESH_SECRET
      );

      // Revoke the entire token family
      db.prepare(
        'UPDATE refresh_tokens SET is_revoked = 1 WHERE family = ?'
      ).run(decoded.family);

      logAudit(decoded.id, 'LOGOUT', null, req);
    } catch {
      // Token may be invalid/expired, but we still want to logout
    }
  }

  return res.json({ success: true, message: 'Logged out successfully' });
});

// ------------------------------------------------------------------
// GET /api/auth/me — Get current user profile
// ------------------------------------------------------------------
router.get('/me', verifyAccessToken, (req, res) => {
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, username, email, role, status, provider, display_name,
              avatar_url, is_active, created_at, github_pat
       FROM users WHERE id = ?`
    )
    .get(req.user.id);

  if (!user) {
    return res.status(404).json({
      error: 'NotFound',
      message: 'User not found',
    });
  }

  return res.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      provider: user.provider,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      createdAt: user.created_at,
      github_pat: !!user.github_pat,
    },
  });
});

// ------------------------------------------------------------------
// POST /api/auth/register — Create a new user (admin only)
// ------------------------------------------------------------------
router.post(
  '/register',
  verifyAccessToken,
  requireRole('admin'),
  (req, res) => {
    const { username, email, password, role = 'viewer', displayName } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Username, email, and password are required',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'Password must be at least 8 characters',
      });
    }

    const validRoles = ['admin', 'developer', 'viewer'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        error: 'BadRequest',
        message: `Role must be one of: ${validRoles.join(', ')}`,
      });
    }

    try {
      const db = getDb();
      const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);
      const hashedPassword = bcrypt.hashSync(password, saltRounds);

      const result = db
        .prepare(
          `INSERT INTO users (username, email, password, role, display_name)
         VALUES (?, ?, ?, ?, ?)`
        )
        .run(username, email, hashedPassword, role, displayName || username);

      const newUser = db
        .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?')
        .get(result.lastInsertRowid);

      logAudit(
        req.user.id,
        'USER_CREATED',
        { newUserId: newUser.id, username },
        req
      );

      return res.status(201).json({
        success: true,
        user: newUser,
      });
    } catch (error) {
      if (error.message.includes('UNIQUE constraint')) {
        return res.status(409).json({
          error: 'Conflict',
          message: 'Username or email already exists',
        });
      }
      console.error('Registration error:', error);
      return res.status(500).json({
        error: 'ServerError',
        message: 'Internal server error',
      });
    }
  }
);

// ------------------------------------------------------------------
// GET /api/auth/users — List all users (admin only)
// ------------------------------------------------------------------
router.get('/users', verifyAccessToken, requireRole('admin'), (req, res) => {
  const db = getDb();
  const users = db
    .prepare(
      `SELECT id, username, email, role, status, provider, display_name,
              avatar_url, is_active, created_at
       FROM users ORDER BY created_at DESC`
    )
    .all();

  return res.json({ success: true, users });
});

// ------------------------------------------------------------------
// Google OAuth Routes
// ------------------------------------------------------------------
router.get(
  '/google',
  passport.authenticate('google', { scope: ['profile', 'email'], session: false, prompt: 'select_account' })
);

router.get(
  '/google/callback',
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${process.env.DOCUSAURUS_URL || 'http://localhost:3000'}/login?error=google_auth_failed`,
  }),
  (req, res) => {
    const accessToken = generateAccessToken(req.user);
    const refreshData = generateRefreshToken(req.user);

    logAudit(req.user.id, 'LOGIN_SUCCESS', { provider: 'google' }, req);

    // Redirect to frontend with a one-time auth code
    const frontendUrl = process.env.DOCUSAURUS_URL || 'http://localhost:3000';
    const params = new URLSearchParams({
      accessToken,
      refreshToken: refreshData.token,
      provider: 'google',
    });
    res.redirect(`${frontendUrl}/login/callback?${params.toString()}`);
  }
);

// ------------------------------------------------------------------
// GitHub OAuth Routes
// ------------------------------------------------------------------
router.get(
  '/github',
  passport.authenticate('github', { scope: ['user:email'], session: false })
);

router.get(
  '/github/callback',
  passport.authenticate('github', {
    session: false,
    failureRedirect: `${process.env.DOCUSAURUS_URL || 'http://localhost:3000'}/login?error=github_auth_failed`,
  }),
  (req, res) => {
    const accessToken = generateAccessToken(req.user);
    const refreshData = generateRefreshToken(req.user);

    logAudit(req.user.id, 'LOGIN_SUCCESS', { provider: 'github' }, req);

    const frontendUrl = process.env.DOCUSAURUS_URL || 'http://localhost:3000';
    const params = new URLSearchParams({
      accessToken,
      refreshToken: refreshData.token,
      provider: 'github',
    });
    res.redirect(`${frontendUrl}/login/callback?${params.toString()}`);
  }
);

// ------------------------------------------------------------------
// GET /api/auth/providers — List available auth providers
// ------------------------------------------------------------------
router.get('/providers', (req, res) => {
  const providers = ['local'];
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.push('google');
  }
  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
    providers.push('github');
  }
  return res.json({ success: true, providers });
});

module.exports = router;
