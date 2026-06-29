const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const simpleGit = require('simple-git');
const { getDb } = require('../config/database');
const { verifyAccessToken, requireApproved, logAudit } = require('../middleware/auth');
const crypto = require('crypto');
const { execSync } = require('child_process');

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

// Helper for safe path resolution to prevent directory traversal
function getSafePath(baseDir, userPath) {
  if (!userPath) return null;
  // Normalize and resolve the absolute path
  const resolvedPath = path.resolve(baseDir, userPath);
  // Ensure the resolved path still starts with the base directory
  if (!resolvedPath.startsWith(path.resolve(baseDir))) {
    return null;
  }
  return resolvedPath;
}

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
    db.prepare("UPDATE users SET github_pat = ?, updated_at = datetime('now') WHERE id = ?")
      .run(encrypt(pat), req.user.id);

    // Ensure URL has a protocol
    let finalRepoUrl = repoUrl;
    if (!finalRepoUrl.startsWith('http://') && !finalRepoUrl.startsWith('https://')) {
      finalRepoUrl = 'https://' + finalRepoUrl;
    }

    // Extract repo name from URL (e.g., https://github.com/user/repo.git -> repo)
    const repoName = finalRepoUrl.split('/').pop().replace('.git', '');
    const wsPath = getWorkspacePath(req.user.username);
    const targetPath = getSafePath(wsPath, repoName);
    if (!targetPath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid repository name' });

    // Ensure user workspace directory exists
    fs.mkdirSync(wsPath, { recursive: true });

    if (fs.existsSync(targetPath)) {
      return res.status(400).json({ error: 'Conflict', message: 'Repository folder already exists in workspace' });
    }

    // Construct URL with PAT for cloning
    const urlObj = new URL(finalRepoUrl);
    urlObj.username = 'oauth2'; // standard for github PATs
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
// POST /api/workspace/github/sync — Pull latest changes from GitHub
// ------------------------------------------------------------------
router.post('/github/sync', async (req, res) => {
  const { repoFolder } = req.body;
  if (!repoFolder) {
    return res.status(400).json({ error: 'BadRequest', message: 'Repository folder required' });
  }

  const wsPath = getWorkspacePath(req.user.username);
  const repoPath = getSafePath(wsPath, repoFolder);
  if (!repoPath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid repository folder' });

  if (!fs.existsSync(repoPath) || !fs.existsSync(path.join(repoPath, '.git'))) {
    return res.status(404).json({ error: 'NotFound', message: 'Repository not found in workspace' });
  }

  try {
    const db = getDb();
    const user = db.prepare('SELECT github_pat FROM users WHERE id = ?').get(req.user.id);
    const pat = decrypt(user?.github_pat);

    const git = simpleGit(repoPath);

    // If PAT available, ensure remote URL uses it for auth
    if (pat) {
      try {
        const remotes = await git.getRemotes(true);
        const origin = remotes.find(r => r.name === 'origin');
        if (origin && origin.refs && origin.refs.fetch) {
          const urlObj = new URL(origin.refs.fetch);
          urlObj.username = 'oauth2';
          urlObj.password = pat;
          await git.remote(['set-url', 'origin', urlObj.toString()]);
        }
      } catch (e) {
        console.error('Failed to update remote URL:', e.message);
      }
    }

    await git.pull({ '--rebase': 'true' });

    logAudit(req.user.id, 'REPO_SYNCED', { repo: repoFolder }, req);
    res.json({ success: true, message: 'Repository synced successfully' });
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ error: 'GitError', message: 'Failed to sync repository. ' + (error.message || '') });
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
  if (!filePath) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid path' });
  }

  const fullPath = getSafePath(getWorkspacePath(req.user.username), filePath);
  if (!fullPath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid path' });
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
  
  if (!filePath || content === undefined) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid data' });
  }

  // Automatically sanitize frontmatter before saving
  content = sanitizeFrontmatter(content);

  const wsPath = getWorkspacePath(req.user.username);
  const fullPath = getSafePath(wsPath, filePath);
  if (!fullPath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid path' });
  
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
        
        try {
          await git.pull({ '--rebase': 'true' });
        } catch (pullErr) {
          console.error('Git pull rebase warning:', pullErr.message);
          // Ignore pull error, it might be an empty remote or conflict we can't auto-resolve
        }
        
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

  if (!file || !folderPath) {
    return res.status(400).json({ error: 'BadRequest', message: 'Invalid upload data' });
  }

  const wsPath = getWorkspacePath(req.user.username);
  const targetDir = getSafePath(wsPath, folderPath);
  if (!targetDir) return res.status(400).json({ error: 'BadRequest', message: 'Invalid folder path' });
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

// Recursive copy function (shared with admin)
const copyRecursiveSync = (src, dest) => {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    fs.readdirSync(src).forEach((childItemName) => {
      if (childItemName === '.git') return;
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

// Auto-increment version helper
const autoIncrementVersion = (lastVersion) => {
  if (!lastVersion) return 'v1.0.0';
  const match = lastVersion.match(/^v?(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!match) return 'v1.0.0';
  const [, major, minor, patch] = match;
  return `v${major}.${minor}.${parseInt(patch, 10) + 1}`;
};

// ------------------------------------------------------------------
// POST /api/workspace/publish-request — Request publishing
// Internal: auto-approved immediately (no admin needed)
// Public: requires admin approval
// ------------------------------------------------------------------
router.post('/publish-request', (req, res) => {
  const { sourceFolder, targetName, targetType, versionTag } = req.body;

  if (!sourceFolder || !targetName || !targetType) {
    return res.status(400).json({ error: 'BadRequest', message: 'Missing required fields' });
  }

  // Validate source folder exists in workspace
  const wsPath = getWorkspacePath(req.user.username);
  const sourcePath = getSafePath(wsPath, sourceFolder);
  if (!sourcePath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid source folder' });
  
  if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isDirectory()) {
    return res.status(400).json({ error: 'BadRequest', message: 'Source folder does not exist in your workspace' });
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

    // Helper to auto-publish to internal
    const autoPublishInternal = (srcPath, tgtName, verTag) => {
      const targetBase = path.join(__dirname, '..', '..', 'internal-docs');
      const targetPath = getSafePath(targetBase, tgtName);
      if (!targetPath) throw new Error('Invalid target path');

      // Clean overwrite if target exists
      if (fs.existsSync(targetPath)) {
        const items = fs.readdirSync(targetPath);
        for (const item of items) {
          if (item.startsWith('.')) continue;
          const itemPath = path.join(targetPath, item);
          if (fs.lstatSync(itemPath).isDirectory()) {
            deleteRecursiveSync(itemPath);
          } else {
            fs.unlinkSync(itemPath);
          }
        }
      }

      fs.mkdirSync(targetPath, { recursive: true });
      copyRecursiveSync(srcPath, targetPath);

      // Handle versioning
      let finalVersionTag = verTag;
      if (!finalVersionTag) {
        const lastApproved = db.prepare(`
          SELECT version_tag FROM publish_requests 
          WHERE target_name = ? AND target_type = 'internal' AND status = 'approved'
          ORDER BY updated_at DESC LIMIT 1
        `).get(tgtName);
        if (lastApproved && lastApproved.version_tag) {
          finalVersionTag = autoIncrementVersion(lastApproved.version_tag);
        }
      }

      let versioningMessage = '';
      if (finalVersionTag) {
        const pluginId = `internal-${tgtName}`;
        try {
          const docusaurusRoot = path.join(__dirname, '..', '..');
          execSync(`npx docusaurus docs:version:${pluginId} "${finalVersionTag}"`, { cwd: docusaurusRoot, stdio: 'pipe' });
          versioningMessage = ` and versioned as ${finalVersionTag}`;
        } catch (err) {
          console.error('Versioning warning:', err.message);
          versioningMessage = ` (versioning to ${finalVersionTag} skipped)`;
        }
      }

      // Touch docusaurus config to trigger reload
      const configPath = path.join(__dirname, '..', '..', 'docusaurus.config.ts');
      if (fs.existsSync(configPath)) {
        const now = new Date();
        fs.utimesSync(configPath, now, now);
      }

      return { finalVersionTag, versioningMessage };
    };

    if (targetType === 'internal') {
      // Internal: auto-approve immediately — no admin needed
      const result = db.prepare(
        'INSERT INTO publish_requests (user_id, source_folder, target_name, target_type, version_tag, status) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(req.user.id, sourceFolder, targetName, 'internal', versionTag || null, 'approved');

      try {
        const { finalVersionTag, versioningMessage } = autoPublishInternal(sourcePath, targetName, versionTag);
        if (finalVersionTag) {
          db.prepare('UPDATE publish_requests SET version_tag = ? WHERE id = ?').run(finalVersionTag, result.lastInsertRowid);
        }
        logAudit(req.user.id, 'PUBLISH_AUTO_APPROVED', { sourceFolder, targetType: 'internal', targetName }, req);
        res.json({ success: true, message: `Published to internal docs successfully${versioningMessage}! Available to all team members now.` });
      } catch (pubErr) {
        console.error('Auto-publish internal failed:', pubErr);
        // Revert status to pending if publish fails
        db.prepare('UPDATE publish_requests SET status = \'pending\' WHERE id = ?').run(result.lastInsertRowid);
        res.status(500).json({ error: 'ServerError', message: 'Failed to auto-publish: ' + pubErr.message });
      }

    } else {
      // Public: requires admin approval
      db.prepare(
        'INSERT INTO publish_requests (user_id, source_folder, target_name, target_type, version_tag) VALUES (?, ?, ?, ?, ?)'
      ).run(req.user.id, sourceFolder, targetName, targetType, versionTag || null);

      logAudit(req.user.id, 'PUBLISH_REQUESTED', { sourceFolder, targetType }, req);
      res.json({ success: true, message: 'Publish request submitted to admin for approval.' });
    }
  } catch (error) {
    console.error('Publish request error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to submit request' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/publish-history — Get past publish requests for user
// ------------------------------------------------------------------
router.get('/publish-history', (req, res) => {
  try {
    const db = getDb();
    const requests = db.prepare(`
      SELECT id, source_folder, target_name, target_type, version_tag, status, created_at, updated_at
      FROM publish_requests
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id);

    res.json({ success: true, requests });
  } catch (error) {
    console.error('Publish history error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to fetch publish history' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/publish-status — Check if workspace folder has changes since last publish
// ------------------------------------------------------------------
router.get('/publish-status', async (req, res) => {
  const { folder } = req.query;
  if (!folder) {
    return res.status(400).json({ error: 'BadRequest', message: 'Folder path required' });
  }

  try {
    const db = getDb();
    const wsPath = getWorkspacePath(req.user.username);
    const folderPath = getSafePath(wsPath, folder);
    if (!folderPath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid folder path' });

    if (!fs.existsSync(folderPath)) {
      return res.json({ success: true, status: 'not-found' });
    }

    // Check git status first
    let hasUnpushed = false;
    let isGitRepo = fs.existsSync(path.join(folderPath, '.git'));
    if (isGitRepo) {
      try {
        const git = simpleGit(folderPath);
        const statusSummary = await git.status();
        hasUnpushed = !statusSummary.isClean() || statusSummary.ahead > 0;
      } catch (err) {
        console.error('Git status check failed:', err);
      }
    }

    if (hasUnpushed) {
      return res.json({
        success: true,
        status: 'unpushed',
        folder,
      });
    }

    // Find the latest approved publish for this folder (both internal and public)
    const lastPublic = db.prepare(`
      SELECT id, target_name, target_type, version_tag, updated_at
      FROM publish_requests
      WHERE user_id = ? AND source_folder = ? AND status = 'approved' AND target_type = 'public'
      ORDER BY updated_at DESC
      LIMIT 1
    `).get(req.user.id, folder);

    const lastInternal = db.prepare(`
      SELECT id, target_name, target_type, version_tag, updated_at
      FROM publish_requests
      WHERE user_id = ? AND source_folder = ? AND status = 'approved' AND target_type = 'internal'
      ORDER BY updated_at DESC
      LIMIT 1
    `).get(req.user.id, folder);

    if (!lastPublic && !lastInternal) {
      return res.json({ success: true, status: 'never-published', folder });
    }

    let lastPublish = null;
    if (lastPublic && lastInternal) {
      lastPublish = (new Date(lastPublic.updated_at) > new Date(lastInternal.updated_at)) ? lastPublic : lastInternal;
    } else {
      lastPublish = lastPublic || lastInternal;
    }

    // Compare: get the most recent mtime of any file in the workspace folder
    const getLatestMtime = (dir) => {
      let latest = 0;
      try {
        const items = fs.readdirSync(dir);
        for (const item of items) {
          if (item === '.git') continue;
          const itemPath = path.join(dir, item);
          const stat = fs.statSync(itemPath);
          if (stat.isDirectory()) {
            const subLatest = getLatestMtime(itemPath);
            if (subLatest > latest) latest = subLatest;
          } else {
            if (stat.mtimeMs > latest) latest = stat.mtimeMs;
          }
        }
      } catch (e) {
        // ignore
      }
      return latest;
    };

    const latestMtime = getLatestMtime(folderPath);
    const publishTime = new Date(lastPublish.updated_at).getTime();

    // If mtime is newer than publish time (but it's already pushed), it's ready to publish
    const status = latestMtime > publishTime ? 'ready-to-publish' : 'up-to-date';

    res.json({
      success: true,
      status,
      folder,
      lastPublish: {
        targetName: lastPublish.target_name,
        targetType: lastPublish.target_type,
        versionTag: lastPublish.version_tag,
        publishedAt: lastPublish.updated_at,
      },
      lastPublic: lastPublic ? {
        targetName: lastPublic.target_name,
        targetType: lastPublic.target_type,
        versionTag: lastPublic.version_tag,
        publishedAt: lastPublic.updated_at
      } : null,
      lastInternal: lastInternal ? {
        targetName: lastInternal.target_name,
        targetType: lastInternal.target_type,
        versionTag: lastInternal.version_tag,
        publishedAt: lastInternal.updated_at
      } : null
    });
  } catch (error) {
    console.error('Publish status error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to check publish status' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/logs — Get git logs and tags for a repository
// ------------------------------------------------------------------
router.get('/logs', async (req, res) => {
  const repoFolder = req.query.repo;
  if (!repoFolder) {
    return res.status(400).json({ error: 'BadRequest', message: 'Repository folder required' });
  }

  const wsPath = getWorkspacePath(req.user.username);
  const repoPath = getSafePath(wsPath, repoFolder);
  if (!repoPath) return res.status(400).json({ error: 'BadRequest', message: 'Invalid repository path' });

  if (!fs.existsSync(repoPath) || !fs.existsSync(path.join(repoPath, '.git'))) {
    return res.status(404).json({ error: 'NotFound', message: 'Repository not found' });
  }

  try {
    const git = simpleGit(repoPath);
    const log = await git.log({ n: 20 });
    const tags = await git.tags();

    res.json({
      success: true,
      logs: log.all,
      tags: tags.all
    });
  } catch (error) {
    console.error('Git log error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to fetch git logs' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/products — Get all generated products
// ------------------------------------------------------------------
router.get('/products', (req, res) => {
  try {
    const rootDir = path.join(__dirname, '..', '..');
    const productsDir = path.join(rootDir, 'products');
    const internalDir = path.join(rootDir, 'internal-docs');

    const getFirstDocId = (dirPath) => {
      try {
        const files = fs.readdirSync(dirPath);
        const mdFiles = files.filter(f => f.endsWith('.md') || f.endsWith('.mdx'));
        if (mdFiles.includes('intro.md')) return 'intro';
        if (mdFiles.length > 0) return mdFiles[0].replace(/\.mdx?$/, '');
      } catch (e) {
        // ignore
      }
      return 'intro';
    };

    const publicProducts = fs.existsSync(productsDir)
      ? fs.readdirSync(productsDir).filter(f => fs.statSync(path.join(productsDir, f)).isDirectory()).map(f => ({ targetName: f, docId: getFirstDocId(path.join(productsDir, f)) }))
      : [];
      
    const internalProducts = fs.existsSync(internalDir)
      ? fs.readdirSync(internalDir).filter(f => fs.statSync(path.join(internalDir, f)).isDirectory()).map(f => ({ targetName: f, docId: getFirstDocId(path.join(internalDir, f)) }))
      : [];

    res.json({ success: true, products: { public: publicProducts, internal: internalProducts } });
  } catch (error) {
    res.status(500).json({ error: 'ServerError', message: 'Failed to read products' });
  }
});

// ------------------------------------------------------------------
// GET /api/workspace/metadata — Get product metadata
// ------------------------------------------------------------------
router.get('/metadata', (req, res) => {
  try {
    const metaPath = path.join(__dirname, '..', '..', 'products-meta.json');
    if (!fs.existsSync(metaPath)) {
      return res.json({ success: true, metadata: {} });
    }
    const metadata = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    res.json({ success: true, metadata });
  } catch (error) {
    res.status(500).json({ error: 'ServerError', message: 'Failed to read metadata' });
  }
});

// ------------------------------------------------------------------
// POST /api/workspace/metadata — Update product metadata
// ------------------------------------------------------------------
router.post('/metadata', upload.single('logo'), (req, res) => {
  const { productId, title, description } = req.body;
  const file = req.file;

  if (!productId) {
    return res.status(400).json({ error: 'BadRequest', message: 'Product ID required' });
  }

  try {
    const metaPath = path.join(__dirname, '..', '..', 'products-meta.json');
    let metadata = {};
    if (fs.existsSync(metaPath)) {
      try {
        metadata = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch(e){}
    }

    if (!metadata[productId]) {
      metadata[productId] = {};
    }

    if (title !== undefined) metadata[productId].title = title;
    if (description !== undefined) metadata[productId].description = description;

    if (file) {
      const targetDir = path.join(__dirname, '..', '..', 'static', 'uploads');
      if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
      const filename = `${productId}-${Date.now()}${path.extname(file.originalname)}`;
      const targetPath = path.join(targetDir, filename);
      fs.copyFileSync(file.path, targetPath);
      fs.unlinkSync(file.path);
      metadata[productId].logo = `/uploads/${filename}`;
    }

    fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2), 'utf8');

    // Touch docusaurus config to trigger reload
    const configPath = path.join(__dirname, '..', '..', 'docusaurus.config.ts');
    if (fs.existsSync(configPath)) {
      const now = new Date();
      fs.utimesSync(configPath, now, now);
    }

    res.json({ success: true, message: 'Metadata updated successfully', metadata: metadata[productId] });
  } catch (error) {
    console.error('Metadata update error:', error);
    res.status(500).json({ error: 'ServerError', message: 'Failed to update metadata' });
  }
});

module.exports = router;
