const fs = require('fs');
const path = require('path');

const getDocPlugins = () => {
  const dirs = fs.readdirSync(__dirname).filter(file => {
    return fs.statSync(path.join(__dirname, file)).isDirectory() && file.startsWith('docs-');
  });
  return dirs.map(dir => dir.replace('docs-', ''));
};
console.log(getDocPlugins());
