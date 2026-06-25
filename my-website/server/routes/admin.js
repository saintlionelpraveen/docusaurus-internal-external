const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { getDb } = require('../config/database');
const { verifyAccessToken, requireRole, logAudit } = require('../middleware/auth');

// All routes require admin
router.use(verifyAccessToken);
router.use(requireRole('admin'));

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
      SELECT pr.id, pr.source_folder, pr.target_name, pr.target_type, pr.status, pr.created_at,
             u.username, u.display_name
      FROM publish_requests pr
      JOIN users u ON pr.user_id = u.id
      ORDER BY pr.created_at DESC
    `).all();
    
    res.json({ success: true, requests });
  } catch (error) {
    console.error('Failed to get publish requests:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to fetch requests' });
  }
});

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
      return res.json({ success: true, message: 'Request rejected' });
    }

    // --- APPROVAL LOGIC (Copy Files) ---
    // Source: workspaces/<username>/<source_folder>
    const sourcePath = path.join(__dirname, '..', '..', 'workspaces', request.username, request.source_folder);
    
    // Target: products/<target_name> OR internal-docs/<target_name>
    const targetBaseDir = request.target_type === 'public' ? 'products' : 'internal-docs';
    const targetPath = path.join(__dirname, '..', '..', targetBaseDir, request.target_name);

    if (!fs.existsSync(sourcePath)) {
      return res.status(400).json({ error: 'BadRequest', message: 'Source folder no longer exists in workspace' });
    }

    // Ensure target directory exists and copy contents
    fs.mkdirSync(targetPath, { recursive: true });
    
    // Recursive copy function
    const copyRecursiveSync = (src, dest) => {
      const exists = fs.existsSync(src);
      const stats = exists && fs.statSync(src);
      const isDirectory = exists && stats.isDirectory();
      if (isDirectory) {
        if (!fs.existsSync(dest)) fs.mkdirSync(dest);
        fs.readdirSync(src).forEach((childItemName) => {
          copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
        });
      } else {
        fs.copyFileSync(src, dest);
      }
    };

    copyRecursiveSync(sourcePath, targetPath);

    // Update DB
    db.prepare("UPDATE publish_requests SET status = 'approved', updated_at = datetime('now') WHERE id = ?").run(id);
    logAudit(req.user.id, 'PUBLISH_APPROVED', { requestId: id, target: `${targetBaseDir}/${request.target_name}` }, req);

    // Trigger Docusaurus reload by touching the config file
    const configPath = path.join(__dirname, '..', '..', 'docusaurus.config.ts');
    if (fs.existsSync(configPath)) {
      const now = new Date();
      fs.utimesSync(configPath, now, now);
    }

    res.json({ success: true, message: `Successfully published to ${targetBaseDir}/${request.target_name}` });
  } catch (error) {
    console.error('Approval failed:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to process approval' });
  }
});

module.exports = router;
