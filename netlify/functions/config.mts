import { env } from "../../src/cloud/env";
export default async () =>
  Response.json(
    {
      url: env("SUPABASE_URL") || "",
      key: env("SUPABASE_PUBLISHABLE_KEY") || "",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
