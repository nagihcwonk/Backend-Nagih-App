const { execSync } = require('child_process');

const name = process.argv[2];
if (!name) {
  console.error('Usage: npm run generate <name>');
  process.exit(1);
}

execSync(`nest g mo ${name}`, { stdio: 'inherit' });
execSync(`nest g co ${name}`, { stdio: 'inherit' });
execSync(`nest g s ${name}`, { stdio: 'inherit' });
