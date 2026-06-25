const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) { 
      results = results.concat(walk(file));
    } else if (file.endsWith('.md') || file.endsWith('.mdx')) {
      results.push(file);
    }
  });
  return results;
}

const mdFiles = walk('./products');

mdFiles.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  // Remove the block if it only contains sidebar_position
  content = content.replace(/^---\nsidebar_position:\s*\d+\n---\n*/m, '');
  // Or remove just the sidebar_position line if there are other frontmatter properties
  content = content.replace(/^sidebar_position:\s*\d+\n/gm, '');
  fs.writeFileSync(file, content);
});
console.log('Removed sidebar_position from ' + mdFiles.length + ' files.');
