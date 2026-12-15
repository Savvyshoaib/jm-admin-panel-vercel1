import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const mediaServiceWorker = readFileSync(join(repoRoot, "public", "media-sw.js"), "utf8");

const script = readFileSync(new URL("./redeploy-admin-preprod.sh", import.meta.url), "utf8");
const start = script.indexOf("# 2. Extract");
const end = script.indexOf("# 4. Repoint", start);
assert.ok(start >= 0 && end > start, "deployment staging boundaries must exist");
const staging = script.slice(start, end);
const activeSha = "a".repeat(40);
const nextSha = "b".repeat(40);

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), "jm-admin-deploy-test-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const releases = join(base, "releases");
  mkdirSync(join(releases, activeSha), { recursive: true });
  writeFileSync(join(releases, activeSha, "index.html"), "active content");
  symlinkSync(`releases/${activeSha}`, join(base, "current"));
  return { base, releases };
}

function stage({ base, releases }, sha, archiveValid) {
  return spawnSync("bash", ["-c", `
set -uo pipefail
tar() {
  [ "$ARCHIVE_VALID" = "true" ] || return 42
  printf '%s' 'replacement content' > "$4/index.html"
}
${staging}
`], {
    env: {
      PATH: process.env.PATH,
      BASE: base,
      RELEASES: releases,
      RELEASE_SHA: sha,
      ARCHIVE_VALID: String(archiveValid),
    },
    encoding: "utf8",
    timeout: 5000,
  });
}

function activeContent({ base }) {
  return readFileSync(join(base, "current", "index.html"), "utf8");
}

test("retrying the active release never replaces its served files", (t) => {
  const dirs = fixture(t);
  const result = stage(dirs, activeSha, true);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(activeContent(dirs), "active content");
});

test("a failed extraction on an active-release retry cannot delete served files", (t) => {
  const dirs = fixture(t);
  stage(dirs, activeSha, false);
  assert.equal(activeContent(dirs), "active content");
});

test("a new release is staged without changing the active release", (t) => {
  const dirs = fixture(t);
  const result = stage(dirs, nextSha, true);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(activeContent(dirs), "active content");
  assert.equal(readFileSync(join(dirs.releases, nextSha, "index.html"), "utf8"), "replacement content");
});

test("a failed new release leaves the current release readable", (t) => {
  const dirs = fixture(t);
  const result = stage(dirs, nextSha, false);
  assert.notEqual(result.status, 0);
  assert.equal(activeContent(dirs), "active content");
});

test("preprod media fallback never reads production storage", () => {
  assert.ok(
    mediaServiceWorker.includes("jm-admin-preprod.qiko.ai"),
    "service worker must know the preprod admin hostname",
  );
  assert.ok(
    mediaServiceWorker.includes("https://jm-backend-preprod.qiko.ai"),
    "service worker must map preprod admin to the preprod backend",
  );
  assert.ok(
    mediaServiceWorker.includes("self.location.hostname"),
    "storage origin must be selected from the request hostname",
  );
  assert.doesNotMatch(
    mediaServiceWorker,
    /const STORAGE_ORIGIN = "https:\/\/jm-backend\.qiko\.ai"/,
    "storage origin must not be a single unconditional production origin",
  );
  assert.ok(
    mediaServiceWorker.includes('hostname === "jm-admin.qiko.ai"'),
    "production storage origin must require the explicit production hostname",
  );
  assert.ok(
    mediaServiceWorker.includes("return null"),
    "unknown hostnames must fail closed instead of defaulting to production",
  );
  assert.ok(
    mediaServiceWorker.includes("if (!STORAGE_ORIGIN) return direct"),
    "proxyStorage must not reach a remote backend when the hostname is unknown",
  );
});

test("scratch artifacts are not shipped", () => {
  const scratch = readdirSync(join(repoRoot, "scripts")).filter((name) => name.startsWith("_"));
  assert.deepEqual(scratch, []);
});
