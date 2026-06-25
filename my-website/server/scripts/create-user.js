/**
 * CLI tool to create new users.
 * Run with: node scripts/create-user.js <username> <email> <password> [role]
 * Roles: admin, developer, viewer (default: viewer)
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const bcrypt = require('bcryptjs');
const { initDatabase, getDb, closeDatabase } = require('../config/database');

const args = process.argv.slice(2);

if (args.length < 3) {
  console.error('\n❌ Error: Missing arguments.');
  console.error('Usage: node scripts/create-user.js <username> <email> <password> [role]');
  console.error('Roles: admin, developer, viewer (default: viewer)');
  console.error('\nExample: node scripts/create-user.js john john@example.com SecurePass123 developer\n');
  process.exit(1);
}

const [username, email, password, role = 'viewer'] = args;

const validRoles = ['admin', 'developer', 'viewer'];
if (!validRoles.includes(role)) {
  console.error(`\n❌ Invalid role: "${role}". Must be one of: ${validRoles.join(', ')}\n`);
  process.exit(1);
}

if (password.length < 8) {
  console.error('\n❌ Password must be at least 8 characters.\n');
  process.exit(1);
}

try {
  initDatabase();
  const db = getDb();

  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(username, email);

  if (existing) {
    console.error(`\n❌ User with username "${username}" or email "${email}" already exists.\n`);
    process.exit(1);
  }

  const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);
  const hashedPassword = bcrypt.hashSync(password, saltRounds);

  const result = db
    .prepare(
      `INSERT INTO users (username, email, password, role, display_name, provider)
       VALUES (?, ?, ?, ?, ?, 'local')`
    )
    .run(username, email, hashedPassword, role, username);

  console.log('\n✅ User created successfully!');
  console.log(`   ID:       ${result.lastInsertRowid}`);
  console.log(`   Username: ${username}`);
  console.log(`   Email:    ${email}`);
  console.log(`   Role:     ${role}\n`);

  closeDatabase();
} catch (error) {
  console.error('\n❌ Failed to create user:', error.message, '\n');
  process.exit(1);
}
