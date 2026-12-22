// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// Everything the page can say, so the font file carries nothing else: 69 KB
// with both axes, against 90 KB for the full Latin set.
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));

// https://astro.build/config
export default defineConfig({
  site: 'https://seanmh.com',
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Archivo',
      cssVariable: '--font-archivo',
      weights: ['400 800'],
      styles: ['normal'],
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
      options: {
        experimental: { variableAxis: { wdth: [['100', '125']] }, glyphs: [...ASCII, ...'×−–—…°’é'] }
      }
    }
  ],
  vite: {
    plugins: [tailwindcss()],
    // Without a target, esbuild assumes evergreen browsers and strips -webkit-
    // prefixes that older iOS Safari still needs (user-select, backdrop-filter).
    build: { cssTarget: 'safari15' }
  },
  integrations: [sitemap()]
});
