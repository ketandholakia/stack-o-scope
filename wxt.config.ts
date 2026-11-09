import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Stack-O-Scope',
    description: 'Local-first, explainable website technology intelligence.',
    // Version comes from package.json; do not duplicate it here.
    minimum_chrome_version: '116',
    permissions: ['activeTab', 'storage', 'scripting', 'sidePanel'],
    action: { default_title: 'Stack-O-Scope' },
    icons: {
      16: 'icons/16.png',
      32: 'icons/32.png',
      48: 'icons/48.png',
      128: 'icons/128.png',
    },
    side_panel: { default_path: 'sidepanel.html' },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'none'",
    },
  },
});
