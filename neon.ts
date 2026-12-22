import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  auth: true,
  buckets: {
    videos: {
      access: "public_read",
    },
  },
  functions: {
    tvapi: {
      name: "Bachpan TV API",
      source: "backend/index.ts",
    },
  },
});
