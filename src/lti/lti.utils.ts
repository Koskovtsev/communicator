import type { Request } from 'express';

const firstValue = (value?: string | string[]): string | undefined =>
  (Array.isArray(value) ? value[0] : value)?.split(',')[0].trim();

/** Public server origin taking proxies (Render, ngrok) into account. */
export function getPublicOrigin(req: Request): string {
  const headers = req.headers ?? {};
  const proto =
    firstValue(headers['x-forwarded-proto']) || req.protocol || 'https';
  const host = firstValue(headers['x-forwarded-host']) || headers.host;
  return `${proto}://${host}`;
}

/** Parameter from body or query (Moodle can send both GET and POST). */
export function pick(req: Request, key: string): string | undefined {
  const value = req.body?.[key] ?? req.query?.[key];
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined;
}

export const trimSlash = (s: string): string => s.replace(/\/+$/, '');
