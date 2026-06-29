const db = require('./server/node_modules/better-sqlite3')('server/data/auth.db');
const fs = require('fs');
const path = require('path');

// 1. Database Wipe
db.prepare("DELETE FROM users WHERE role != 'admin'").run();
db.prepare("DELETE FROM publish_requests").run();
db.prepare("DELETE FROM audit_log").run();
db.prepare("DELETE FROM refresh_tokens").run();
console.log('Database wiped successfully.');

// 2. Filesystem Wipe Helper
const deleteContents = (dirPath) => {
  if (fs.existsSync(dirPath)) {
    const files = fs.readdirSync(dirPath);
    for (const file of files) {
      if (file !== '.gitkeep') {
        fs.rmSync(path.join(dirPath, file), { recursive: true, force: true });
      }
    }
    console.log(`Cleared contents of ${dirPath}`);
  }
};

// Clear target directories
deleteContents('products');
deleteContents('internal-docs');
deleteContents('workspaces');

// Clear dynamic versioning folders and files
const rootFiles = fs.readdirSync(__dirname);
for (const file of rootFiles) {
  if (
    file.endsWith('_versioned_docs') ||
    file.endsWith('_versioned_sidebars') ||
    file.endsWith('_versions.json') ||
    file === 'versioned_docs' ||
    file === 'versioned_sidebars' ||
    file === 'versions.json'
  ) {
    fs.rmSync(path.join(__dirname, file), { recursive: true, force: true });
    console.log(`Deleted versioning file/folder: ${file}`);
  }
}

console.log('Wipe complete.');
