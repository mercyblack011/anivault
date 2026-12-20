// Puts the built web app and the PHP service together, ready to upload to htdocs.
import { cpSync, existsSync, rmSync } from 'node:fs';
if (!existsSync('server/api/config.php')) throw new Error('server/api/config.php is missing. Copy config.example.php and fill it in.');
rmSync('release/site', { recursive: true, force: true });
// Every browser the app supports reads woff2, so the older font copies would only slow the upload
cpSync('dist', 'release/site', { recursive: true, filter: f => !f.endsWith('.woff') });
cpSync('server', 'release/site', { recursive: true, filter: f => !f.endsWith('config.example.php') });
console.log('Upload everything inside release/site to htdocs');
