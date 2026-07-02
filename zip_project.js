const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

// Output file destination
const output = fs.createWriteStream(path.join(__dirname, 'delivery-tracker.zip'));
const archive = archiver('zip', {
  zlib: { level: 9 } // Highest compression level
});

output.on('close', function() {
  console.log(`\n======================================================`);
  console.log(`ZIP Bundle Created Successfully!`);
  console.log(`Total Size: ${(archive.pointer() / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Path: ${path.join(__dirname, 'delivery-tracker.zip')}`);
  console.log(`======================================================\n`);
});

archive.on('error', function(err) {
  console.error('Error during zipping process:', err);
  process.exit(1);
});

archive.pipe(output);

// Glob files while ignoring binaries and package manager generated logs/modules
archive.glob('**/*', {
  cwd: __dirname,
  ignore: [
    'node_modules/**',
    'backend/node_modules/**',
    'frontend/node_modules/**',
    'backend/database.sqlite',
    'backend/database.sqlite-journal',
    'delivery-tracker.zip',
    'package-lock.json',
    'backend/package-lock.json',
    'frontend/package-lock.json',
    '.git/**',
    '.agents/**',
    'dist/**',
    'frontend/dist/**'
  ]
});

archive.finalize();
