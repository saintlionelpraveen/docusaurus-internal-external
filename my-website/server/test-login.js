const { initDatabase, getDb } = require('./config/database');
const bcrypt = require('bcryptjs');

initDatabase();
const db = getDb();
const username = 'superadmin@docs.local';
const password = 'SuperSecretPass123!';

const user = db.prepare('SELECT * FROM users WHERE (username = ? OR email = ?) AND provider = ?').get(username, username, 'local');

if (!user) {
  console.log("User not found!");
} else {
  console.log("User found:", user);
  const isValid = bcrypt.compareSync(password, user.password);
  console.log("Is password valid?", isValid);
}
