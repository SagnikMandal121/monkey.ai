import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { authenticate } from '../auth/middleware';
import { rateLimit } from '../rate-limit';
import { badRequest, quotaExceeded } from '../errors';
import type { Deps } from './deps';

function startOfMonth(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export async function registerTranscribe(app: FastifyInstance, deps: Deps): Promise<void> {
  const { store, transcriber, config } = deps;

  app.post(
    '/v1/transcribe',
    { preHandler: [authenticate(store, config), rateLimit(config)] },
    async (req) => {
      const auth = req.auth!;

      // Fair-use cap check (before spending on ASR).
      const sub = await store.getSubscription(auth.userId);
      const minutesIncluded = sub?.minutesIncluded ?? config.freeMinutes;
      const periodStart = sub?.currentPeriodStart ?? startOfMonth();
      const usedSeconds = await store.sumUsageSecondsSince(auth.userId, periodStart);
      if (usedSeconds >= minutesIncluded * 60) throw quotaExceeded();

      // Collect the audio file + form fields.
      let audioBuf: Buffer | undefined;
      const fields: Record<string, string> = {};
      const parts = (req as any).parts();
      for await (const part of parts) {
        if (part.type === 'file') {
          audioBuf = await part.toBuffer();
        } else {
          fields[part.fieldname] = String(part.value);
        }
      }
      if (!audioBuf || audioBuf.length === 0) {
        throw badRequest('missing_audio', 'Attach an audio file in the "file" field.');
      }

      const tmp = path.join(os.tmpdir(), `monkey-${randomUUID()}.wav`);
      fs.writeFileSync(tmp, audioBuf);
      let result;
      try {
        result = await transcriber(tmp, {
          mode: fields.mode,
          style: fields.style,
          dictionary: fields.dictionary,
          instruction: fields.instruction,
          languageCode: fields.language_code,
        });
      } finally {
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* ignore */
        }
      }

      let seconds = result.usage?.audio_duration_s;
      if (seconds == null) {
        const core = await import('@monkey/core');
        seconds = core.wavDurationSeconds(audioBuf) ?? 0;
      }

      const provider = result.usage?.provider ?? 'unknown';
      await store.recordUsage(auth.userId, seconds, provider);

      return {
        raw: result.raw,
        cleaned: result.cleaned,
        usage: { seconds: Number(Number(seconds).toFixed(2)), provider },
      };
    }
  );
}
