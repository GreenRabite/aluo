// Keep the existing export command; the streaming dataset importer uses Python 3.11+.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
execFileSync('python3', [path.join(__dirname, 'export-imdb.py'), ...process.argv.slice(2)], { stdio: 'inherit' });
