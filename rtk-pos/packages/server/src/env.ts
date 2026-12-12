import { z } from 'zod';

const EnvSchema = z.object({
  PORT: z.string().default('3333'),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().default('./dev.sqlite'),
});

export const env = EnvSchema.parse(process.env);
