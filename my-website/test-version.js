const fs = require('fs');

const getNextVersion = (pluginId) => {
  const versionsFile = `${pluginId}_versions.json`;
  if (!fs.existsSync(versionsFile)) return 'v1.0.0';
  
  try {
    const versions = JSON.parse(fs.readFileSync(versionsFile, 'utf8'));
    if (!Array.isArray(versions) || versions.length === 0) return 'v1.0.0';
    
    const latest = versions[0]; // Docusaurus prepends latest version to the top
    const match = latest.match(/^v(\d+)\.(\d+)\.(\d+)$/);
    if (match) {
      return `v${match[1]}.${parseInt(match[2]) + 1}.0`;
    }
    return `${latest}-update`;
  } catch(e) {
    return 'v1.0.0';
  }
};

console.log(getNextVersion('ghost'));
