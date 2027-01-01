import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import { join } from "node:path";
import { prepareFaceModel } from "../../scripts/prepare-face-models.mjs";

const MODEL_BYTES = Buffer.from("test face model");
const MODEL = {
  filename: "face-model.task",
  url: "https://example.invalid/face-model.task",
  sha256: createHash("sha256").update(MODEL_BYTES).digest("hex"),
};

test("downloads and saves a face model with the expected SHA-256", async (t) => {
  const targetDir = await mkdtemp(join(os.tmpdir(), "face-model-"));
  t.after(() => rm(targetDir, { recursive: true, force: true }));

  await prepareFaceModel(targetDir, MODEL, async (url) => {
    assert.equal(url, MODEL.url);
    return new Response(MODEL_BYTES);
  });

  assert.equal((await readFile(join(targetDir, MODEL.filename))).toString(), MODEL_BYTES.toString());
});

test("reuses a cached face model with the expected SHA-256", async (t) => {
  const targetDir = await mkdtemp(join(os.tmpdir(), "face-model-"));
  t.after(() => rm(targetDir, { recursive: true, force: true }));
  const modelPath = join(targetDir, MODEL.filename);
  await writeFile(modelPath, MODEL_BYTES);

  await prepareFaceModel(targetDir, MODEL, async () => assert.fail("cached model should be reused"));

  assert.equal((await readFile(modelPath)).toString(), MODEL_BYTES.toString());
});

test("replaces a damaged cached face model with verified bytes", async (t) => {
  const targetDir = await mkdtemp(join(os.tmpdir(), "face-model-"));
  t.after(() => rm(targetDir, { recursive: true, force: true }));
  const modelPath = join(targetDir, MODEL.filename);
  await writeFile(modelPath, "damaged");

  await prepareFaceModel(targetDir, MODEL, async () => new Response(MODEL_BYTES));

  assert.equal((await readFile(modelPath)).toString(), MODEL_BYTES.toString());
});

test("rejects a face model with unexpected SHA-256 without caching it", async (t) => {
  const targetDir = await mkdtemp(join(os.tmpdir(), "face-model-"));
  t.after(() => rm(targetDir, { recursive: true, force: true }));
  await assert.rejects(
    prepareFaceModel(targetDir, MODEL, async () => new Response("unexpected bytes")),
    /SHA-256 mismatch/,
  );
  await assert.rejects(readFile(join(targetDir, MODEL.filename)), { code: "ENOENT" });
});

test("fails on an unsuccessful download without writing a face model", async (t) => {
  const targetDir = await mkdtemp(join(os.tmpdir(), "face-model-"));
  t.after(() => rm(targetDir, { recursive: true, force: true }));
  await assert.rejects(
    prepareFaceModel(targetDir, MODEL, async () => new Response(null, { status: 503 })),
    /HTTP 503/,
  );
  await assert.rejects(readFile(join(targetDir, MODEL.filename)), { code: "ENOENT" });
});
