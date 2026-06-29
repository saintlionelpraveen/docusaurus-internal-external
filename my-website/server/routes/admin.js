const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { getDb } = require('../config/database');
const { verifyAccessToken, requireRole, logAudit } = require('../middleware/auth');
const bcrypt = require('bcryptjs');
const multer = require('multer');

// Configure multer for logo uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const dest = path.join(__dirname, '..', '..', 'static', 'img');
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    cb(null, 'custom-logo-' + Date.now() + ext);
  }
});
const upload = multer({ storage: storage });

// All routes require admin
router.use(verifyAccessToken);
router.use(requireRole('admin'));

// Helper for safe path resolution to prevent directory traversal
function getSafePath(baseDir, userPath) {
  if (!userPath) return null;
  const resolvedPath = path.resolve(baseDir, userPath);
  if (!resolvedPath.startsWith(path.resolve(baseDir))) {
    return null;
  }
  return resolvedPath;
}

// ------------------------------------------------------------------
// GET /api/admin/users — List all users
// ------------------------------------------------------------------
router.get('/users', (req, res) => {
  try {
    const db = getDb();
    const users = db.prepare(`
      SELECT id, username, email, role, status, provider, display_name, avatar_url, created_at 
      FROM users 
      ORDER BY created_at DESC
    `).all();
    
    res.json({ success: true, users });
  } catch (error) {
    console.error('Failed to get users:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to fetch users' });
  }
});

// ------------------------------------------------------------------
// PUT /api/admin/users/:id/status — Approve/reject/update user
// ------------------------------------------------------------------
router.put('/users/:id/status', (req, res) => {
  const { id } = req.params;
  const { status, role } = req.body;
  
  if (!status || !role) {
    return res.status(400).json({ error: 'BadRequest', message: 'Status and role required' });
  }

  try {
    const db = getDb();
    
    // Check if user exists
    const user = db.prepare('SELECT id, username FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: 'NotFound', message: 'User not found' });
    }

    db.prepare("UPDATE users SET status = ?, role = ?, updated_at = datetime('now') WHERE id = ?")
      .run(status, role, id);
      
    logAudit(req.user.id, 'USER_UPDATED', { targetUserId: id, status, role }, req);
    
    res.json({ success: true, message: 'User updated successfully' });
  } catch (error) {
    console.error('Failed to update user:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to update user' });
  }
});

// ------------------------------------------------------------------
// GET /api/admin/publish-requests — List all publish requests
// ------------------------------------------------------------------
router.get('/publish-requests', (req, res) => {
  try {
    const db = getDb();
    const requests = db.prepare(`
      SELECT pr.id, pr.source_folder, pr.target_name, pr.target_type, pr.version_tag,
             pr.status, pr.created_at, pr.updated_at,
             u.username, u.display_name
      FROM publish_requests pr
      JOIN users u ON pr.user_id = u.id
      ORDER BY 
        CASE pr.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'rejected' THEN 2 END,
        pr.created_at DESC
    `).all();
    
    // For each request, check if this is an update (previous approved publish exists for same target)
    const enrichedRequests = requests.map(r => {
      const previousPublish = db.prepare(`
        SELECT id, version_tag, updated_at 
        FROM publish_requests 
        WHERE target_name = ? AND target_type = ? AND status = 'approved' AND id != ?
        ORDER BY updated_at DESC LIMIT 1
      `).get(r.target_name, r.target_type, r.id);

      return {
        ...r,
        isUpdate: !!previousPublish,
        previousVersion: previousPublish?.version_tag || null,
      };
    });
    
    res.json({ success: true, requests: enrichedRequests });
  } catch (error) {
    console.error('Failed to get publish requests:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to fetch requests' });
  }
});

// Recursive copy function
const copyRecursiveSync = (src, dest) => {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    fs.readdirSync(src).forEach((childItemName) => {
      if (childItemName === '.git') return; // Skip .git folders
      copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    fs.copyFileSync(src, dest);
  }
};

// Recursive delete function
const deleteRecursiveSync = (dirPath) => {
  if (fs.existsSync(dirPath)) {
    fs.readdirSync(dirPath).forEach((file) => {
      const curPath = path.join(dirPath, file);
      if (fs.lstatSync(curPath).isDirectory()) {
        deleteRecursiveSync(curPath);
      } else {
        fs.unlinkSync(curPath);
      }
    });
    fs.rmdirSync(dirPath);
  }
};

// Auto-increment version helper (v1.0.0 -> v1.0.1)
const autoIncrementVersion = (lastVersion) => {
  if (!lastVersion) return 'v1.0.0';
  const match = lastVersion.match(/^v?(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!match) return 'v1.0.0';
  const [, major, minor, patch, suffix] = match;
  return `v${major}.${minor}.${parseInt(patch, 10) + 1}`;
};

// ------------------------------------------------------------------
// POST /api/admin/publish-requests/:id/approve
// ------------------------------------------------------------------
router.post('/publish-requests/:id/approve', (req, res) => {
  const { id } = req.params;
  const { action } = req.body; // 'approve' or 'reject'

  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid action' });
  }

  try {
    const db = getDb();
    
    const request = db.prepare(`
      SELECT pr.*, u.username 
      FROM publish_requests pr
      JOIN users u ON pr.user_id = u.id
      WHERE pr.id = ? AND pr.status = 'pending'
    `).get(id);
    
    if (!request) {
      return res.status(404).json({ error: 'NotFound', message: 'Pending request not found' });
    }

    if (action === 'reject') {
      db.prepare("UPDATE publish_requests SET status = 'rejected', updated_at = datetime('now') WHERE id = ?").run(id);
      logAudit(req.user.id, 'PUBLISH_REJECTED', { requestId: id, target: request.target_name }, req);
      return res.json({ success: true, message: 'Request rejected' });
    }

    // --- APPROVAL LOGIC (Copy Files) ---
    // Source: workspaces/<username>/<source_folder>
    const wsBase = path.join(__dirname, '..', '..', 'workspaces', request.username);
    const sourcePath = getSafePath(wsBase, request.source_folder);
    
    // Target: products/<target_name> OR internal-docs/<target_name>
    const targetBaseDir = request.target_type === 'public' ? 'products' : 'internal-docs';
    const targetBase = path.join(__dirname, '..', '..', targetBaseDir);
    const targetPath = getSafePath(targetBase, request.target_name);

    if (!sourcePath || !targetPath) {
      return res.status(400).json({ error: 'BadRequest', message: 'Invalid paths detected' });
    }

    if (!fs.existsSync(sourcePath)) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: `Source folder "${request.source_folder}" no longer exists in ${request.username}'s workspace. Available folders: ${getAvailableFolders(request.username)}` 
      });
    }

    // Clean overwrite: if target exists, remove old contents first
    if (fs.existsSync(targetPath)) {
      console.log(`[PUBLISH] Cleaning existing target: ${targetPath}`);
      // Delete all files/folders except .git, versioned_docs, etc. that Docusaurus might manage
      const items = fs.readdirSync(targetPath);
      for (const item of items) {
        // Preserve Docusaurus versioning artifacts if they exist
        if (item.startsWith('.')) continue;
        const itemPath = path.join(targetPath, item);
        if (fs.lstatSync(itemPath).isDirectory()) {
          deleteRecursiveSync(itemPath);
        } else {
          fs.unlinkSync(itemPath);
        }
      }
    }

    // Ensure target directory exists and copy contents
    fs.mkdirSync(targetPath, { recursive: true });
    copyRecursiveSync(sourcePath, targetPath);

    // Handle versioning
    let versionTag = request.version_tag;
    let versioningMessage = '';

    // Auto-version if no explicit tag provided
    if (!versionTag) {
      const lastApproved = db.prepare(`
        SELECT version_tag FROM publish_requests 
        WHERE target_name = ? AND target_type = ? AND status = 'approved' AND id != ?
        ORDER BY updated_at DESC LIMIT 1
      `).get(request.target_name, request.target_type, id);
      
      if (lastApproved && lastApproved.version_tag) {
        versionTag = autoIncrementVersion(lastApproved.version_tag);
      }
    }

    if (versionTag) {
      const { execSync } = require('child_process');
      const pluginId = request.target_type === 'public' ? request.target_name : `internal-${request.target_name}`;
      try {
        // Run from the Docusaurus root directory (my-website)
        const docusaurusRoot = path.join(__dirname, '..', '..');
        execSync(`npx docusaurus docs:version:${pluginId} "${versionTag}"`, { cwd: docusaurusRoot, stdio: 'pipe' });
        versioningMessage = ` and versioned as ${versionTag}`;
        // Update the version_tag in the request record
        db.prepare("UPDATE publish_requests SET version_tag = ? WHERE id = ?").run(versionTag, id);
      } catch (err) {
        console.error('Failed to run docusaurus versioning:', err.message);
        versioningMessage = ` (Warning: Versioning to ${versionTag} failed: ${err.message})`;
      }
    }

    // Update DB
    db.prepare("UPDATE publish_requests SET status = 'approved', updated_at = datetime('now') WHERE id = ?").run(id);
    logAudit(req.user.id, 'PUBLISH_APPROVED', { requestId: id, target: `${targetBaseDir}/${request.target_name}`, version: versionTag }, req);

    // Trigger Docusaurus reload by touching the config file
    const configPath = path.join(__dirname, '..', '..', 'docusaurus.config.ts');
    if (fs.existsSync(configPath)) {
      const now = new Date();
      fs.utimesSync(configPath, now, now);
    }

    res.json({ success: true, message: `Successfully published to ${targetBaseDir}/${request.target_name}${versioningMessage}` });
  } catch (error) {
    console.error('Approval failed:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to process approval: ' + error.message });
  }
});

// Helper to list available folders for error messages
function getAvailableFolders(username) {
  try {
    const wsPath = path.join(__dirname, '..', '..', 'workspaces', username);
    if (!fs.existsSync(wsPath)) return '(workspace not found)';
    return fs.readdirSync(wsPath)
      .filter(f => fs.statSync(path.join(wsPath, f)).isDirectory() && f !== '.git')
      .join(', ') || '(empty workspace)';
  } catch {
    return '(error reading workspace)';
  }
}

// ------------------------------------------------------------------
// GET /api/admin/profile — Get site settings and profile info
// ------------------------------------------------------------------
router.get('/profile', (req, res) => {
  try {
    const db = getDb();
    const user = db.prepare('SELECT username FROM users WHERE id = ?').get(req.user.id);
    res.json({
      success: true,
      profile: {
        username: user.username,
        siteTitle: process.env.SITE_TITLE || 'Documentation Hub',
        siteLogo: process.env.SITE_LOGO || 'img/logo.svg'
      }
    });
  } catch (error) {
    console.error('Failed to get profile:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to fetch profile' });
  }
});

// ------------------------------------------------------------------
// PUT /api/admin/profile — Update profile and site settings
// ------------------------------------------------------------------
router.put('/profile', upload.single('logoFile'), (req, res) => {
  const { username, password, siteTitle } = req.body;
  let siteLogo = req.body.siteLogo;
  if (req.file) {
    siteLogo = 'img/' + req.file.filename;
  }

  try {
    const db = getDb();
    
    // Update user in SQLite if username or password provided
    if (username || password) {
      if (password) {
        const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);
        const hashedPassword = bcrypt.hashSync(password, saltRounds);
        db.prepare("UPDATE users SET password = ?, updated_at = datetime('now') WHERE id = ?").run(hashedPassword, req.user.id);
      }
      if (username) {
        db.prepare("UPDATE users SET username = ?, updated_at = datetime('now') WHERE id = ?").run(username, req.user.id);
      }
    }

    // Update .env file
    const envPath = path.join(__dirname, '..', '..', '.env');
    if (fs.existsSync(envPath)) {
      let envContent = fs.readFileSync(envPath, 'utf8');
      let lines = envContent.split(/\r?\n/);
      
      const updates = {};
      if (username) updates['ADMIN_USERNAME'] = username;
      if (password) updates['ADMIN_PASSWORD'] = password;
      if (siteTitle) updates['SITE_TITLE'] = siteTitle;
      if (siteLogo) updates['SITE_LOGO'] = siteLogo;

      for (const [key, value] of Object.entries(updates)) {
        const keyIndex = lines.findIndex(line => line.startsWith(`${key}=`));
        if (keyIndex !== -1) {
          lines[keyIndex] = `${key}=${value}`;
        } else {
          lines.push(`${key}=${value}`);
        }
      }
      fs.writeFileSync(envPath, lines.join('\n'));
      
      // Update process.env so it's available immediately
      if (siteTitle) process.env.SITE_TITLE = siteTitle;
      if (siteLogo) process.env.SITE_LOGO = siteLogo;
    }

    // Touch docusaurus config to trigger nodemon/Docusaurus rebuild
    const configPath = path.join(__dirname, '..', '..', 'docusaurus.config.ts');
    if (fs.existsSync(configPath)) {
      const now = new Date();
      fs.utimesSync(configPath, now, now);
    }

    logAudit(req.user.id, 'ADMIN_PROFILE_UPDATED', { username, siteTitle }, req);
    res.json({ success: true, message: 'Profile and site settings updated successfully' });
  } catch (error) {
    console.error('Failed to update profile:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to update profile' });
  }
});

module.exports = router;
