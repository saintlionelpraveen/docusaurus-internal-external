const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const GitHubStrategy = require('passport-github2').Strategy;
const bcrypt = require('bcryptjs');
const { getDb } = require('./database');

/**
 * Initialize Passport.js with authentication strategies.
 * Supports: Local (username/password), Google OAuth, GitHub OAuth
 */
function initPassport(app) {
  app.use(passport.initialize());

  // ------------------------------------------------------------------
  // Local Strategy (Username + Password)
  // ------------------------------------------------------------------
  passport.use(
    new LocalStrategy(
      { usernameField: 'username', passwordField: 'password' },
      (username, password, done) => {
        try {
          const db = getDb();
          const user = db
            .prepare(
              'SELECT * FROM users WHERE (username = ? OR email = ?) AND provider = ?'
            )
            .get(username, username, 'local');

          if (!user) {
            return done(null, false, { message: 'Invalid credentials' });
          }

          if (!user.is_active) {
            return done(null, false, { message: 'Account is deactivated' });
          }

          if (!user.password) {
            return done(null, false, {
              message: 'Please use OAuth to sign in',
            });
          }

          const isValid = bcrypt.compareSync(password, user.password);
          if (!isValid) {
            return done(null, false, { message: 'Invalid credentials' });
          }

          // Update last login
          db.prepare(
            "UPDATE users SET updated_at = datetime('now') WHERE id = ?"
          ).run(user.id);

          return done(null, user);
        } catch (error) {
          return done(error);
        }
      }
    )
  );

  // ------------------------------------------------------------------
  // Google OAuth Strategy (only if credentials are configured)
  // ------------------------------------------------------------------
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          callbackURL: `http://localhost:${process.env.API_PORT || 3001}/api/auth/google/callback`,
          scope: ['profile', 'email'],
        },
        (accessToken, refreshToken, profile, done) => {
          try {
            const db = getDb();
            const email =
              profile.emails && profile.emails[0]
                ? profile.emails[0].value
                : null;
            const displayName = profile.displayName || '';
            const avatarUrl =
              profile.photos && profile.photos[0]
                ? profile.photos[0].value
                : null;

            if (!email) {
              return done(null, false, {
                message: 'No email found in Google profile',
              });
            }

            // Check if user exists with this Google provider ID
            let user = db
              .prepare(
                'SELECT * FROM users WHERE provider = ? AND provider_id = ?'
              )
              .get('google', profile.id);

            if (!user) {
              // Check if email already exists (link accounts)
              const existingUser = db
                .prepare('SELECT * FROM users WHERE email = ?')
                .get(email);

              if (existingUser) {
                // Update existing user with Google provider info
                db.prepare(
                  `UPDATE users SET
                    provider = 'google', provider_id = ?,
                    display_name = COALESCE(display_name, ?),
                    avatar_url = COALESCE(avatar_url, ?),
                    updated_at = datetime('now')
                  WHERE id = ?`
                ).run(profile.id, displayName, avatarUrl, existingUser.id);
                user = db
                  .prepare('SELECT * FROM users WHERE id = ?')
                  .get(existingUser.id);
              } else {
                // Create new user
                const username = email.split('@')[0] + '_google';
                const result = db
                  .prepare(
                    `INSERT INTO users (username, email, provider, provider_id, display_name, avatar_url, role)
                    VALUES (?, ?, 'google', ?, ?, ?, 'viewer')`
                  )
                  .run(username, email, profile.id, displayName, avatarUrl);
                user = db
                  .prepare('SELECT * FROM users WHERE id = ?')
                  .get(result.lastInsertRowid);
              }
            } else {
              // Update avatar and display name
              db.prepare(
                `UPDATE users SET
                  display_name = ?, avatar_url = ?,
                  updated_at = datetime('now')
                WHERE id = ?`
              ).run(displayName, avatarUrl, user.id);
            }

            if (!user.is_active) {
              return done(null, false, { message: 'Account is deactivated' });
            }

            return done(null, user);
          } catch (error) {
            return done(error);
          }
        }
      )
    );
    console.log('  ✓ Google OAuth strategy configured');
  } else {
    console.log(
      '  ⚠ Google OAuth not configured (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env)'
    );
  }

  // ------------------------------------------------------------------
  // GitHub OAuth Strategy (only if credentials are configured)
  // ------------------------------------------------------------------
  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
    passport.use(
      new GitHubStrategy(
        {
          clientID: process.env.GITHUB_CLIENT_ID,
          clientSecret: process.env.GITHUB_CLIENT_SECRET,
          callbackURL: `http://localhost:${process.env.API_PORT || 3001}/api/auth/github/callback`,
          scope: ['user:email'],
        },
        (accessToken, refreshToken, profile, done) => {
          try {
            const db = getDb();
            const email =
              profile.emails && profile.emails[0]
                ? profile.emails[0].value
                : `${profile.username}@github.local`;
            const displayName =
              profile.displayName || profile.username || '';
            const avatarUrl =
              profile.photos && profile.photos[0]
                ? profile.photos[0].value
                : null;

            // Check if user exists with this GitHub provider ID
            let user = db
              .prepare(
                'SELECT * FROM users WHERE provider = ? AND provider_id = ?'
              )
              .get('github', String(profile.id));

            if (!user) {
              // Check if email already exists
              const existingUser = db
                .prepare('SELECT * FROM users WHERE email = ?')
                .get(email);

              if (existingUser) {
                db.prepare(
                  `UPDATE users SET
                    provider = 'github', provider_id = ?,
                    display_name = COALESCE(display_name, ?),
                    avatar_url = COALESCE(avatar_url, ?),
                    updated_at = datetime('now')
                  WHERE id = ?`
                ).run(
                  String(profile.id),
                  displayName,
                  avatarUrl,
                  existingUser.id
                );
                user = db
                  .prepare('SELECT * FROM users WHERE id = ?')
                  .get(existingUser.id);
              } else {
                const username = (profile.username || 'github_user') + '_gh';
                const result = db
                  .prepare(
                    `INSERT INTO users (username, email, provider, provider_id, display_name, avatar_url, role)
                    VALUES (?, ?, 'github', ?, ?, ?, 'viewer')`
                  )
                  .run(
                    username,
                    email,
                    String(profile.id),
                    displayName,
                    avatarUrl
                  );
                user = db
                  .prepare('SELECT * FROM users WHERE id = ?')
                  .get(result.lastInsertRowid);
              }
            } else {
              db.prepare(
                `UPDATE users SET
                  display_name = ?, avatar_url = ?,
                  updated_at = datetime('now')
                WHERE id = ?`
              ).run(displayName, avatarUrl, user.id);
            }

            if (!user.is_active) {
              return done(null, false, { message: 'Account is deactivated' });
            }

            return done(null, user);
          } catch (error) {
            return done(error);
          }
        }
      )
    );
    console.log('  ✓ GitHub OAuth strategy configured');
  } else {
    console.log(
      '  ⚠ GitHub OAuth not configured (set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env)'
    );
  }

  console.log('  ✓ Local authentication strategy configured');
}

module.exports = { initPassport };
