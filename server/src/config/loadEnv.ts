import fs from 'fs';
import path from 'path';

/**
 * Minimal .env loader for the RSM server.
 *
 * Node does not read .env automatically, and the previous build relied on the
 * hosting environment to provide variables. This loads `server/.env` when it
 * exists, without overriding variables that are already set by the host.
 */
const envPath = path.resolve(__dirname, '../../.env');

try {
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');

    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      const separator = line.indexOf('=');
      if (separator <= 0) continue;

      const key = line.slice(0, separator).trim();
      let value = line.slice(separator + 1).trim();

      if (
        (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
        (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
      ) {
        value = value.slice(1, -1);
      }

      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
} catch (error) {
  console.warn('[Env] Could not read server/.env:', (error as Error)?.message);
}
