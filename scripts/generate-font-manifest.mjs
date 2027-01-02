import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const FONT_DIR = join(process.cwd(), 'public', 'font');
const MANIFEST_PATH = join(FONT_DIR, 'fonts.json');

async function main() {
  try {
    const entries = await readdir(FONT_DIR, { withFileTypes: true });
    const byFamily = new Map();
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(woff2|ttf)$/i.test(entry.name)) continue;
      const family = entry.name.replace(/\.(woff2|ttf)$/i, '');
      if (!byFamily.has(family) || /\.woff2$/i.test(entry.name)) {
        byFamily.set(family, entry.name);
      }
    }
    const fontFiles = [...byFamily.values()].sort((a, b) => a.localeCompare(b, 'en'));

    await writeFile(MANIFEST_PATH, JSON.stringify(fontFiles, null, 2) + '\n', 'utf8');
    console.log(`Generated fonts.json with ${fontFiles.length} entries.`);
  } catch (err) {
    console.error('Failed to generate fonts.json:', err);
    process.exitCode = 1;
  }
}

main();

