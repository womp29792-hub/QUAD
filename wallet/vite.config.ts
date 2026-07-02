import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// NOTE on CORS: a browser talking directly to a CometBFT RPC needs that RPC to
// send CORS headers. The uQUAD chains bind Comet to 127.0.0.1 and sit behind a
// reverse proxy, so the public RPC URLs must allow cross-origin GETs. If they
// don't, uncomment the dev proxy below and point each chain's `rpc` at
// `/proxy/<chain>` (dev only).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    // proxy: {
    //   '/proxy/quad':   { target: 'https://core.uquad.org',   changeOrigin: true, secure: true, rewrite: (p) => p.replace(/^\/proxy\/quad/, '') },
    //   '/proxy/infra':  { target: 'https://infra.uquad.org',  changeOrigin: true, secure: true, rewrite: (p) => p.replace(/^\/proxy\/infra/, '') },
    //   '/proxy/bridge': { target: 'https://bridge.uquad.org', changeOrigin: true, secure: true, rewrite: (p) => p.replace(/^\/proxy\/bridge/, '') },
    //   '/proxy/liquid': { target: 'https://liquid.uquad.org', changeOrigin: true, secure: true, rewrite: (p) => p.replace(/^\/proxy\/liquid/, '') },
    // },
  },
});
