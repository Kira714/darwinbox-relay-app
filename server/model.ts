import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { resolve } from 'node:path';
import { descriptions } from './schema.js';
import { fields, type Candidate } from './types.js';
env.cacheDir = resolve(process.env.MODEL_CACHE || '.cache/models');
env.allowLocalModels = false;
export const modelId = 'Xenova/all-MiniLM-L6-v2';
export const modelState = {
  status: process.env.MODEL_ENABLED === 'false' ? 'disabled' : 'idle',
  model: modelId,
  detail:
    'Runs locally. First use downloads model weights; source rows are never sent to the model host.',
};
let encoder: FeatureExtractionPipeline | undefined;
let ready: Promise<void> | undefined;
let references: number[][];
export async function warmModel() {
  if (modelState.status === 'disabled') return;
  if (!ready)
    ready = (async () => {
      modelState.status = 'loading';
      try {
        const createEncoder = pipeline as unknown as (
          task: string,
          model: string,
          options: Record<string, unknown>,
        ) => Promise<FeatureExtractionPipeline>;
        encoder = await createEncoder('feature-extraction', modelId, {
          dtype: 'q8',
          device: 'cpu',
          session_options: { intraOpNumThreads: 2 },
        });
        references = (
          await encoder(
            fields.map((f) => descriptions[f]),
            { pooling: 'mean', normalize: true },
          )
        ).tolist() as number[][];
        modelState.status = 'ready';
        modelState.detail = 'Local MiniLM encoder ready · q8 · column names only';
      } catch (error) {
        modelState.status = 'unavailable';
        modelState.detail = `Rules-only fallback. Model could not load: ${error instanceof Error ? error.message : 'unknown error'}`;
      }
    })();
  await ready;
}
export async function suggest(column: string): Promise<Candidate[]> {
  if (!encoder || modelState.status !== 'ready') return [];
  const vectors = (
    await encoder([column.replace(/[_-]/g, ' ')], { pooling: 'mean', normalize: true })
  ).tolist() as number[][];
  return fields
    .map((field, i) => ({
      field,
      score:
        Math.round(vectors[0].reduce((sum, v, j) => sum + v * references[i][j], 0) * 1000) / 1000,
    }))
    .sort((a, b) => b.score - a.score);
}
