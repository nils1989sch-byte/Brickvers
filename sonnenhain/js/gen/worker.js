// Module worker entry: receives jobs from WorkerPool and posts results back (zero-copy).
import { init, runJob } from './jobs.js';

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { init(m.seed); return; }
  const { out, transfer } = runJob(m);
  self.postMessage({ id: m.id, type: m.type, data: out }, transfer);
};
