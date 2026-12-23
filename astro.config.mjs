import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';
import vercel from '@astrojs/vercel';

// Keystatic, with its page replaced by ours so the admin can have the app's look.
function admin() {
  const base = keystatic();
  const setup = base.hooks['astro:config:setup'];
  return {
    ...base,
    hooks: {
      ...base.hooks,
      'astro:config:setup': (options) => {
        let swapped = false;
        setup({
          ...options,
          injectRoute: (route) => {
            if (route.pattern !== '/keystatic/[...params]') return options.injectRoute(route);
            swapped = true;
            options.injectRoute({ ...route, entrypoint: './src/admin/keystatic.astro' });
          },
        });
        if (!swapped) throw new Error('[admin] Keystatic’s page address changed; update astro.config.mjs.');
      },
    },
  };
}

export default defineConfig({
  // Pages stay static; only the admin (/keystatic), the private app's API and the forms run on the server.
  adapter: vercel(),
  integrations: [react(), admin()],
  vite: {
    plugins: [tailwindcss()],
  },
});
