const simpleGit = require('simple-git');
const fs = require('fs');
const pat = process.env.PAT || 'invalid_pat_for_test';
const repoUrl = 'https://github.com/saintlionelpraveen/doc-tebi.git';
const urlObj = new URL(repoUrl);
urlObj.username = 'superadmin@docs.local';
urlObj.password = pat;
const authRepoUrl = urlObj.toString();
console.log("Cloning from:", authRepoUrl);

if (fs.existsSync('test-clone-dir')) fs.rmSync('test-clone-dir', { recursive: true });

simpleGit().clone(authRepoUrl, 'test-clone-dir')
  .then(() => console.log('Success!'))
  .catch(e => console.error('Error:', e.message));
