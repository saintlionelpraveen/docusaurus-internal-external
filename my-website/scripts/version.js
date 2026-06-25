const { execSync } = require('child_process');

const args = process.argv.slice(2);

if (args.length < 2) {
  console.error('\n❌ Error: Missing arguments.');
  console.error('Usage: npm run version-doc <product> <version>');
  console.error('\nExamples:');
  console.error('  npm run version-doc whatomate 1.0.0          # Public product');
  console.error('  npm run version-doc internal-getting-started 1.0.0  # Internal doc\n');
  process.exit(1);
}

const product = args[0];
const version = args[1];

try {
  console.log(`\n🚀 Tagging version ${version} for ${product}...`);
  // Executes: npx docusaurus docs:version:<product> <version>
  // Works for both public products (e.g., "whatomate") and
  // internal docs (e.g., "internal-getting-started")
  execSync(`npx docusaurus docs:version:${product} ${version}`, { stdio: 'inherit' });
  console.log(`\n✅ Successfully versioned ${product} to ${version}!`);
} catch (error) {
  console.error(`\n❌ Failed to version ${product}. Ensure the product name is correct and the product has an intro.md file.`);
  console.error(`\nFor internal docs, use the plugin ID format: internal-<folder-name>`);
  console.error(`Example: npm run version-doc internal-getting-started 1.0.0\n`);
  process.exit(1);
}
