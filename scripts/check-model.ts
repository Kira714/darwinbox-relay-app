import { warmModel, suggest, modelState } from '../server/model.js';
await warmModel();
console.log(
  JSON.stringify({ modelState, candidates: await suggest('Organizational division') }, null, 2),
);
if (modelState.status !== 'ready') process.exitCode = 1;
