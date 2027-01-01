import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FACE_MODELS = [
  {
    filename: 'face_landmarker.64184e229b263107.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  },
  {
    filename: 'blaze_face_full_range.3698b18f063835bc.tflite',
    url: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite',
    sha256: '3698b18f063835bc609069ef052228fbe86d9c9a6dc8dcb7c7c2d69aed2b181b',
  },
];

export async function prepareFaceModel(targetDir, model, fetchModel = fetch) {
  const targetPath = join(targetDir, model.filename);
  try {
    const cached = await readFile(targetPath);
    if (createHash('sha256').update(cached).digest('hex') === model.sha256) return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const response = await fetchModel(model.url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    throw new Error(`Failed to download ${model.filename}: HTTP ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== model.sha256) {
    throw new Error(`SHA-256 mismatch for ${model.filename}`);
  }
  await mkdir(targetDir, { recursive: true });
  const tempPath = `${targetPath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tempPath, bytes);
    await rename(tempPath, targetPath);
  } finally {
    await rm(tempPath, { force: true });
  }
}

async function main() {
  const targetDir = join(process.cwd(), 'public', 'mediapipe', 'face');
  try {
    for (const model of FACE_MODELS) {
      await prepareFaceModel(targetDir, model);
    }
    console.log('Prepared 2 MediaPipe face models.');
  } catch (error) {
    console.error('Failed to prepare MediaPipe face models:', error);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
