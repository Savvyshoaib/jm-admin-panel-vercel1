import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const S3 = "https://*.s3.eu-central-1.amazonaws.com";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

describe("CSP config", () => {
  it("preprod workflow connect-src allows the S3 region", () => {
    const wf = readFileSync(`${root}/.github/workflows/deploy-preprod.yml`, "utf8");
    expect(wf).toContain(S3);
  });
  it(".env.example connect-src allows the S3 region", () => {
    const env = readFileSync(`${root}/.env.example`, "utf8");
    expect(env).toContain(S3);
  });
});
