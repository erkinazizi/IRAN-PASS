import { z } from "zod";

/** Copying .env.example leaves unused settings empty, which means not set. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
const positiveInt = (fallback: number) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.coerce.number().int().positive().max(1_000_000).default(fallback),
  );
const httpsUrl = z.url({ protocol: /^https$/ });
/** Plain http is fine only on this machine, e.g. for tests. */
const sourceUrl = z.union([
  httpsUrl,
  z.url({ protocol: /^http$/, hostname: /^(127\.0\.0\.1|localhost)$/ }),
]);

const configSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_HOST: z.string().min(1).default("127.0.0.1"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Must be on the same site as the API (e.g. example.com), or admins cannot log in. */
    WEB_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .default("http://localhost:5173")
      .transform((url) => new URL(url).origin),
    /**
     * The addresses of the proxies in front of the API, e.g. "127.0.0.1,10.0.0.0/8". Without it,
     * every visitor behind a proxy has the proxy's address, so they share rate limits and all count
     * as one person. Never trust addresses that visitors can connect from directly.
     */
    TRUST_PROXY: optional(z.string()),
    /** Without it, the monthly sync and the daily sponsorship job have no endpoint. */
    SYNC_TOKEN: optional(z.string().min(32)),
    PRIMARY_SOURCE_CSV_URL: optional(sourceUrl),
    SECONDARY_SOURCE_CSV_URL: optional(sourceUrl),
    REBUILD_WEBHOOK_URL: optional(sourceUrl),
    REBUILD_WEBHOOK_TOKEN: optional(z.string()),
    /** For renewal reminders, e.g. smtps://user:password@smtp.example.com. Needs MAIL_FROM too. */
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    MAIL_FROM: optional(z.string()),
    /**
     * New agency accounts allowed per day (Tehran time), from all visitors together. Sign-ups need
     * no email confirmation, so this stops anyone from creating accounts without limit.
     */
    MAX_DAILY_SIGNUPS: positiveInt(50),
    /** Megabytes of logos and licenses that agencies that are not verified can store, in total. */
    MAX_UNVERIFIED_STORAGE_MB: positiveInt(500),
  })
  .refine((config) => (config.SMTP_URL === undefined) === (config.MAIL_FROM === undefined), {
    path: ["MAIL_FROM"],
    error: "SMTP_URL and MAIL_FROM must be set together",
  });

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
