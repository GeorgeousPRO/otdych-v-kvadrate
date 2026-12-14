// Serve the same subdirectory locally as on GitHub Pages.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const target = '.site/otdych-v-kvadrate';
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of [
  'index.html', 'styles.css', 'src', 'assets', 'vendor', 'robots.txt', 'sitemap.xml',
  'google70a2d01daa10c08b.html', 'yandex_2037c3ea8ee035ae.html', 'CREDITS.md'
]) {
  cpSync(file, target + '/' + file, { recursive: true });
}
