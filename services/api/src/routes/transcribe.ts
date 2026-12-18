import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { authenticate } from '../auth/middleware';
import { rateLimit } from '../rate-limit';
import { z } from 'zod';
import { badRequest, quotaExceeded } from '../errors';
import { logEvent } from '../observability/logger';
import type { Deps } from './deps';

function startOfMonth(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

const TranscribeFields = z.object({
  mode: z.enum(['english', 'roman', 'devanagari']).optional(),
  style: z.enum(['default', 'email', 'message', 'notes']).optional(),
  dictionary: z.string().max(4000).optional(),
  instruction: z.string().max(2000).optional(),
  language_code: z.string().max(16).optional(),
});

function blankToUndefined(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? undefined : value;
}

export async function registerTranscribe(app: FastifyInstance, deps: Deps): Promise<void> {
  const { store, transcriber, config, metrics } = deps;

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
      if (
        audioBuf.length < 12 ||
        audioBuf.toString('ascii', 0, 4) !== 'RIFF' ||
        audioBuf.toString('ascii', 8, 12) !== 'WAVE'
      ) {
        throw badRequest('invalid_audio', 'Audio must be a WAV file (RIFF/WAVE header).');
      }

      const parsedFields = TranscribeFields.parse({
        mode: blankToUndefined(fields.mode),
        style: blankToUndefined(fields.style),
        dictionary: blankToUndefined(fields.dictionary),
        instruction: blankToUndefined(fields.instruction),
        language_code: blankToUndefined(fields.language_code),
      });

      const tmp = path.join(os.tmpdir(), `monkey-${randomUUID()}.wav`);
      fs.writeFileSync(tmp, audioBuf);
      const started = process.hrtime.bigint();
      let result;
      try {
        result = await transcriber(tmp, {
          mode: parsedFields.mode,
          style: parsedFields.style,
          dictionary: parsedFields.dictionary,
          instruction: parsedFields.instruction,
          languageCode: parsedFields.language_code,
        });
      } catch (err) {
        metrics.recordProviderFailure();
        throw err;
      } finally {
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* ignore */
        }
      }

      const provider = result.usage?.provider ?? 'unknown';
      if ((result.usage as any)?.degraded === true) metrics.recordProviderDegraded();

      let seconds = result.usage?.audio_duration_s;
      if (seconds == null) {
        const core = await import('@monkey/core');
        seconds = core.wavDurationSeconds(audioBuf) ?? 0;
      }

      await store.recordUsage(auth.userId, seconds, provider);

      const transcribeMs = Number(process.hrtime.bigint() - started) / 1e6;
      logEvent('transcribe', {
        requestId: (req as any).requestId,
        provider,
        transcribeMs: Number(transcribeMs.toFixed(1)),
        audioSeconds: Number(Number(seconds).toFixed(2)),
      });

      return {
        raw: result.raw,
        cleaned: result.cleaned,
        usage: { seconds: Number(Number(seconds).toFixed(2)), provider },
      };
    }
  );
}
