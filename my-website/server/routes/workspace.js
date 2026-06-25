const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const simpleGit = require('simple-git');
const { getDb } = require('../config/database');
const { verifyAccessToken, requireApproved, logAudit } = require('../middleware/auth');
const crypto = require('crypto');

// Setup multer for file uploads
const upload = multer({ dest: 'uploads/' });

// Encryption config for GitHub PAT
const ENCRYPTION_KEY = crypto.scryptSync(process.env.JWT_ACCESS_SECRET || 'fallback', 'salt', 32);
const IV_LENGTH = 16;

function encrypt(text) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(text);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(text) {
  if (!text) return null;
  try {
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift(), 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
  } catch (e) {
    return null;
  }
}

// All workspace routes require an approved user
router.use(verifyAccessToken);
router.use(requireApproved);

// Helper to get user's workspace path
const getWorkspacePath = (username) => path.join(__dirname, '..', '..', 'workspaces', username);

// ------------------------------------------------------------------
// POST /api/workspace/github/link — Clone repo using PAT
// ------------------------------------------------------------------
router.post('/github/link', async (req, res) => {
  const { pat, repoUrl } = req.body;
  if (!pat || !repoUrl) {
    return res.status(400).json({ error: 'BadRequest', message: 'PAT and Repository URL required' });
  }

  try {
    const db = getDb();
    // Save PAT encrypted
    db.prepare('UPDATE users SET github_pat = ?, updated_at = datetime("now") WHERE id = ?')
      .run(encrypt(pat), req.user.id);

    // Extract repo name from URL (e.g., https://github.com/user/repo.git -> repo)
    const repoName = repoUrl.split('/').pop().replace('.git', '');
    const wsPath = getWorkspacePath(req.user.username);
    const targetPath = path.join(wsPath, repoName);

    // Ensure user workspace directory exists
    fs.mkdirSync(wsPath, { recursive: true });

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({ error: 'Conflict', message: 'Repository folder already exists in workspace' });
    }

    // Construct URL with PAT for cloning
    // Assuming format: https://github.com/user/repo.git
    const urlObj = new URL(repoUrl);
    urlObj.username = req.user.username; // or just use token
    urlObj.password = pat;
    const authRepoUrl = urlObj.toString();

    const git = simpleGit();
    await git.clone(authRepoUrl, targetPath);

    // Configure local git user
    const localGit = simpleGit(targetPath);
    await localGit.addConfig('user.name', req.user.displayName || req.user.username);
    await localGit.addConfig('user.email', req.user.email);

    logAudit(req.user.id, 'GITHUB_LINKED', { repo: repoUrl }, req);
    res.json({ success: true, message: 'Repository linked and cloned successfully' });
  } catch (error) {
    console.error('Git link error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to clone repository. Check URL and PAT.' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/files — List folders and markdown files
// ------------------------------------------------------------------
router.get('/files', (req, res) => {
  const wsPath = getWorkspacePath(req.user.username);
  console.log(`[GET /files] User: ${req.user.username}, wsPath: ${wsPath}`);
  
  if (!fs.existsSync(wsPath)) {
    console.log(`[GET /files] wsPath does NOT exist! Returning empty array.`);
    return res.json({ success: true, items: [] });
  }

  const getFilesRecursive = (dir, baseRoute = '') => {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach((file) => {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);
      if (stat && stat.isDirectory()) {
        if (file !== '.git') { // Ignore git metadata
          results.push({ type: 'folder', name: file, path: path.join(baseRoute, file), children: getFilesRecursive(filePath, path.join(baseRoute, file)) });
        }
      } else if (file.endsWith('.md') || file.endsWith('.mdx')) {
        results.push({ type: 'file', name: file, path: path.join(baseRoute, file) });
      }
    });
    return results;
  };

  try {
    const items = getFilesRecursive(wsPath);
    console.log(`[GET /files] Found ${items.length} top-level items.`);
    res.json({ success: true, items });
  } catch (error) {
    console.error(`[GET /files] Error:`, error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to read workspace' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/file — Read markdown content
// ------------------------------------------------------------------
router.get('/file', (req, res) => {
  const filePath = req.query.path;
  if (!filePath || filePath.includes('..')) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid path' });
  }

  const fullPath = path.join(getWorkspacePath(req.user.username), filePath);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'NotFound', message: 'File not found' });
  }

  try {
    const content = fs.readFileSync(fullPath, 'utf8');
    res.json({ success: true, content });
  } catch (error) {
    res.status(500).json({ error: 'ServerError', message: 'Failed to read file' });
  }
});

// Helper to automatically fix common YAML frontmatter issues (like missing space after colon)
const sanitizeFrontmatter = (content) => {
  if (!content) return content;
  return content.replace(/^---\n([\s\S]*?)\n---/, (match, fm) => {
    // Replace "key:value" with "key: value" while being careful
    const fixedFm = fm.replace(/^([a-zA-Z0-9_-]+):([^\s].*)$/gm, '$1: $2');
    return `---\n${fixedFm}\n---`;
  });
};

// ------------------------------------------------------------------
// PUT /api/workspace/file — Save content, commit, and push
// ------------------------------------------------------------------
router.put('/file', async (req, res) => {
  let { path: filePath, content, commitMessage } = req.body;
  
  if (!filePath || filePath.includes('..') || content === undefined) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid data' });
  }

  // Automatically sanitize frontmatter before saving
  content = sanitizeFrontmatter(content);

  const wsPath = getWorkspacePath(req.user.username);
  const fullPath = path.join(wsPath, filePath);
  
  try {
    // 1. Write file
    fs.writeFileSync(fullPath, content, 'utf8');

    // 2. Try to commit and push if it's a git repo
    // Find nearest .git folder upwards to know the repo root
    let currentDir = path.dirname(fullPath);
    let repoRoot = null;
    while (currentDir !== wsPath && currentDir.startsWith(wsPath)) {
      if (fs.existsSync(path.join(currentDir, '.git'))) {
        repoRoot = currentDir;
        break;
      }
      currentDir = path.dirname(currentDir);
    }

    if (repoRoot) {
      const db = getDb();
      const user = db.prepare('SELECT github_pat FROM users WHERE id = ?').get(req.user.id);
      const pat = decrypt(user.github_pat);

      if (pat) {
        const git = simpleGit(repoRoot);
        // Add auth to remote URL temporarily for push if needed, or rely on already configured remote
        await git.add(fullPath);
        await git.commit(commitMessage || `Update ${path.basename(filePath)} via CMS`);
        await git.push();
      }
    }

    res.json({ success: true, message: 'File saved and pushed successfully' });
  } catch (error) {
    console.error('Save/Push error:', error);
    // Even if push fails, the file is saved locally
    res.status(500).json({ error: 'GitError', message: 'File saved locally, but failed to commit/push to GitHub. Check your PAT.' });
  }
});

// ------------------------------------------------------------------
// POST /api/workspace/upload — Upload a file
// ------------------------------------------------------------------
router.post('/upload', upload.single('file'), (req, res) => {
  const { folderPath, title } = req.body;
  const file = req.file;

  if (!file || !folderPath || folderPath.includes('..')) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid upload data' });
  }

  const wsPath = getWorkspacePath(req.user.username);
  const targetDir = path.join(wsPath, folderPath);
  const filename = title ? `${title.replace(/\s+/g, '-').toLowerCase()}.md` : file.originalname;
  const targetPath = path.join(targetDir, filename);

  try {
    fs.mkdirSync(targetDir, { recursive: true });
    
    // Read uploaded file and prepend title if needed
    let content = fs.readFileSync(file.path, 'utf8');
    if (title && !content.startsWith('#')) {
      content = `# ${title}\n\n${content}`;
    }
    
    // Automatically sanitize frontmatter
    content = sanitizeFrontmatter(content);
    
    fs.writeFileSync(targetPath, content);
    fs.unlinkSync(file.path); // Clean up temp file

    res.json({ success: true, message: 'File uploaded successfully' });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to save uploaded file' });
  }
});

// ------------------------------------------------------------------
// POST /api/workspace/publish-request — Request publishing
// ------------------------------------------------------------------
router.post('/publish-request', (req, res) => {
  const { sourceFolder, targetName, targetType } = req.body;

  if (!sourceFolder || !targetName || !targetType) {
    return res.status(400).json({ error: 'BadRequest', message: 'Missing required fields' });
  }

  if (sourceFolder.includes('..') || targetName.includes('..')) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid paths' });
  }

  try {
    const db = getDb();
    
    // Check if request already exists and is pending
    const existing = db.prepare(
      "SELECT id FROM publish_requests WHERE user_id = ? AND source_folder = ? AND status = 'pending'"
    ).get(req.user.id, sourceFolder);

    if (existing) {
      return res.status(400).json({ error: 'Conflict', message: 'A pending request for this folder already exists' });
    }

    db.prepare(
      'INSERT INTO publish_requests (user_id, source_folder, target_name, target_type) VALUES (?, ?, ?, ?)'
    ).run(req.user.id, sourceFolder, targetName, targetType);

    logAudit(req.user.id, 'PUBLISH_REQUESTED', { sourceFolder, targetType }, req);

    res.json({ success: true, message: 'Publish request submitted to administrators' });
  } catch (error) {
    console.error('Publish request error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to submit request' });
  }
});

module.exports = router;
