/**
 * Seed script — creates the default admin user.
 * Run with: node scripts/seed.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const bcrypt = require('bcryptjs');
const { initDatabase, getDb, closeDatabase } = require('../config/database');

const ADMIN_USER = {
  username: 'admin',
  email: 'admin@docs.local',
  password: 'Admin@123456',
  role: 'admin',
  displayName: 'Administrator',
};

function seed() {
  console.log('\n🌱 Seeding database...\n');

  initDatabase();
  const db = getDb();

  // Check if admin already exists
  const existing = db
    .prepare('SELECT id FROM users WHERE username = ?')
    .get(ADMIN_USER.username);

  if (existing) {
    console.log(`  ⚠ User "${ADMIN_USER.username}" already exists (id: ${existing.id}). Skipping.\n`);
    closeDatabase();
    return;
  }

  const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);
  const hashedPassword = bcrypt.hashSync(ADMIN_USER.password, saltRounds);

  const result = db
    .prepare(
      `INSERT INTO users (username, email, password, role, display_name, provider)
       VALUES (?, ?, ?, ?, ?, 'local')`
    )
    .run(
      ADMIN_USER.username,
      ADMIN_USER.email,
      hashedPassword,
      ADMIN_USER.role,
      ADMIN_USER.displayName
    );

  console.log('  ✅ Admin user created successfully!');
  console.log(`     ID:       ${result.lastInsertRowid}`);
  console.log(`     Username: ${ADMIN_USER.username}`);
  console.log(`     Email:    ${ADMIN_USER.email}`);
  console.log(`     Password: ${ADMIN_USER.password}`);
  console.log(`     Role:     ${ADMIN_USER.role}`);
  console.log('\n  ⚠  IMPORTANT: Change the default password after first login!\n');

  closeDatabase();
}

seed();
