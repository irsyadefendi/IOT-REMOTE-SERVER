// Wrangler secrets (tidak disimpan di wrangler.jsonc).
// File ini otomatis di-merge dengan hasil `npx wrangler types` di worker-configuration.d.ts.
interface Env {
  DEVICE_TOKEN?: string;
  UI_TOKEN?: string;
}
