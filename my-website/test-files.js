const fs = require('fs');
const path = require('path');
const wsPath = path.join(__dirname, 'workspaces/tebilan_google');
const getFilesRecursive = (dir, baseRoute = '') => {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      if (file !== '.git') {
        results.push({ type: 'folder', name: file, path: path.join(baseRoute, file), children: getFilesRecursive(filePath, path.join(baseRoute, file)) });
      }
    } else if (file.endsWith('.md') || file.endsWith('.mdx')) {
      results.push({ type: 'file', name: file, path: path.join(baseRoute, file) });
    }
  });
  return results;
};
try {
  console.log(JSON.stringify(getFilesRecursive(wsPath), null, 2));
} catch (e) {
  console.error("ERROR:", e);
}
