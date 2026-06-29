const simpleGit = require('simple-git');
const repoUrl = 'https://github.com/saintlionelpraveen/doc-tebi.git';
const urlObj = new URL(repoUrl);
urlObj.username = 'superadmin';
urlObj.password = 'ghp_invalid_pat_12345678901234567890';
const authRepoUrl = urlObj.toString();
console.log("Cloning:", authRepoUrl);
simpleGit().clone(authRepoUrl, 'test-dir')
  .then(() => console.log('Success!'))
  .catch(e => console.error('Error string:', e.message));
