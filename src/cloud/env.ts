// Netlify runtime; fallback somente para testes/CLI local.
export const env = (key: string): string | undefined => {
  const runtime = globalThis as typeof globalThis & {
    Netlify?: { env: { get: (key: string) => string | undefined } };
  };
  return runtime.Netlify?.env.get(key) ?? process.env[key];
};
