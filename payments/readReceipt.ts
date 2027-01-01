import { mkdtemp, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWorker, OEM } from 'tesseract.js';
import { telegram } from './telegram.js';
import { parseEvidence } from './evidence.js';

export async function readImage(bytes: Buffer) {
  const langPath = await mkdtemp(join(tmpdir(), 'frc-ocr-'));
  try {
    for (const code of ['eng', 'rus']) {
      const file = code + '.traineddata.gz';
      await copyFile(join(process.cwd(), 'node_modules', '@tesseract.js-data', code,
        '4.0.0_best_int', file), join(langPath, file));
    }
    const worker = await createWorker('eng+rus', OEM.LSTM_ONLY, {
      cacheMethod: 'none', langPath, errorHandler: () => {},
    });
    try {
      const {data} = await worker.recognize(bytes);
      return data.confidence >= 70 ? parseEvidence(data.text, 'receipt') : null;
    } finally {
      await worker.terminate();
    }
  } finally {
    await rm(langPath, { recursive: true, force: true });
  }
}

// Accept Telegram's re-encoded photos only. Do not fetch links or arbitrary files.
export async function readReceipt(token: string, fileId: string) {
  const file = await telegram(token, 'getFile', {file_id: fileId});
  if (!/^photos\/[a-zA-Z0-9_-]+\.jpg$/.test(file.file_path) || !(file.file_size <= 3_000_000)) return null;
  const response = await fetch('https://api.telegram.org/file/bot' + token + '/' + file.file_path, {
    redirect: 'error', signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length !== file.file_size || bytes[0] !== 255 || bytes[1] !== 216) return null;
  return readImage(bytes);
}
