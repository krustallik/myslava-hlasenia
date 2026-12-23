import { defineConfig } from 'vite';
import { viteAppConfig } from '../../viteAppConfig.ts';

export default defineConfig(({ mode }) => viteAppConfig('public', { port: 5173, alias: '@' }, mode));
