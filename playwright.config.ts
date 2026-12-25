import { execSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

// Chạy trên Supabase ở máy. CI đã đưa sẵn các biến này, có kèm dấu ngoặc kép.
if (!process.env.API_URL) {
  const status = execSync("npx supabase status -o env", { encoding: "utf8" });
  for (const [, key, value] of status.matchAll(/^([A-Z0-9_]+)=(.*?)\r?$/gm)) {
    process.env[key] ??= value;
  }
}
const read = (key: string) => (process.env[key] ?? "").replace(/^"|"$/g, "");
const env = {
  NEXT_PUBLIC_SUPABASE_URL: read("API_URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: read("ANON_KEY"),
  SUPABASE_SERVICE_ROLE_KEY: read("SERVICE_ROLE_KEY"),
};
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.NEXT_PUBLIC_SUPABASE_URL)) {
  throw new Error("Test luồng mua chỉ được chạy trên Supabase ở máy.");
}
Object.assign(process.env, env);

const baseURL = "http://127.0.0.1:3210";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    // Chrome có sẵn trên máy lập trình và máy chạy CI, không phải tải thêm trình duyệt.
    channel: "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "dien-thoai",
      use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } },
    },
    {
      name: "may-tinh",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: "npm run build && npm run start -- -p 3210",
    url: baseURL,
    env,
    timeout: 180_000,
  },
});
