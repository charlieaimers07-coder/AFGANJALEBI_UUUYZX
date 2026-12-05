/** Main Render gateway is the default. A course-specific URL stored in Supabase overrides it.
 * This avoids needing Cloudflare Worker runtime variables for a static-assets-only deployment.
 */
export const MAIN_LEO_GATEWAY = 'https://leo-website-5zjp.onrender.com';

export function getLeoGateway(_folderId?: string | null, courseGatewayUrl?: string | null): string {
  const selected = typeof courseGatewayUrl === 'string' ? courseGatewayUrl.trim() : '';
  const url = selected || MAIN_LEO_GATEWAY;
  return url.replace(/\/+$/, '');
}
