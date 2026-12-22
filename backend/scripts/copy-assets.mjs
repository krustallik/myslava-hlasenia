// The compiler copies only code. The migrations and the border of the area are read at runtime.
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

for (const folder of ['db/migrations', 'data']) {
  const target = fileURLToPath(new URL(`../dist/${folder}`, import.meta.url));
  rmSync(target, { recursive: true, force: true });
  cpSync(fileURLToPath(new URL(`../src/${folder}`, import.meta.url)), target, { recursive: true });
}
