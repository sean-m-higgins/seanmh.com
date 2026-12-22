// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// The press explains its shader in the shader. Players need not download that.
const stripShaderComments = {
  name: 'strip-shader-comments',
  apply: /** @type {const} */ ('build'),
  /** @param {string} code @param {string} id */
  transform(code, id) {
    if (!id.endsWith('/render/print.ts')) return;
    const strip = (/** @type {string} */ shader) => shader.replace(/\s*\/\/.*$/gm, '').replace(/^\s+/gm, '');
    return { code: code.replace(/#version 300 es[^`]*/g, strip), map: null };
  }
};

// https://astro.build/config
export default defineConfig({
  site: 'https://seanmh.com',
  vite: {
    plugins: [stripShaderComments, tailwindcss()]
  },
  integrations: [sitemap()]
});
