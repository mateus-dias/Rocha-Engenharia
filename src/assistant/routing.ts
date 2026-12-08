export const providerOrder = (enabled: string[]) =>
  ["gemini", "groq", "openrouter"].filter((p) => enabled.includes(p));
export async function routeAgent<T>(
  enabled: string[],
  run: (provider: string, remaining: number) => Promise<T>,
  budget = 48000,
) {
  const deadline = Date.now() + budget;
  for (const provider of providerOrder(enabled)) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;
    try {
      return await run(provider, remaining);
    } catch {
      /* Try the next configured provider. Never repeat a write. */
    }
  }
  return undefined;
}
