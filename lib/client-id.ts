/**
 * Browser-safe unique id.
 * `crypto.randomUUID` is unavailable in insecure contexts (plain HTTP on an IP),
 * which would break streaming chat and uploads on a freshly deployed server.
 */
export function createClientId(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  const random = Math.random().toString(36).slice(2);
  return `id-${Date.now().toString(36)}-${random}`;
}
