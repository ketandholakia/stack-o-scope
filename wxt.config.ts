import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Stack-O-Scope',
    description: 'Local-first, explainable website technology intelligence.',
    version: '0.1.0',
    minimum_chrome_version: '116',
    permissions: ['activeTab', 'storage', 'scripting', 'sidePanel'],
    action: { default_title: 'Stack-O-Scope' },
    side_panel: { default_path: 'sidepanel.html' },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'none'",
    },
  },
});
