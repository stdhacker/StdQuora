/**
 * Masks an API key so only the trailing 4 characters remain visible.
 * Never returns the full credential.
 */
export function maskApiKey(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 6) {
    return "••••";
  }
  const suffix = trimmed.slice(-4);
  return `••••${suffix}`;
}
