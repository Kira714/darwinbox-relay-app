export const fields = [
  'employee_id',
  'full_name',
  'email',
  'department',
  'job_title',
  'start_date',
  'employment_status',
] as const;
export type Field = (typeof fields)[number];
export type Employee = Partial<Record<Field, string>>;
export interface SourceRow {
  line: number;
  values: Record<string, string>;
}
export interface Source {
  id: string;
  name: string;
  headers: string[];
  rows: SourceRow[];
}
export interface Candidate {
  field: Field;
  score: number;
}
export interface Mapping {
  id: string;
  sourceId: string;
  column: string;
  target: Field | null;
  method: 'alias' | 'model' | 'human' | 'pending' | 'ignored';
  reason: string;
  candidates: Candidate[];
}
export interface Lineage {
  sourceId: string;
  source: string;
  line: number;
  raw: Record<string, string>;
}
export interface RecordRow {
  id: string;
  data: Employee;
  lineage: Lineage[];
  state:
    'ready' | 'review' | 'excluded' | 'delivered' | 'failed' | 'rolled_back' | 'rollback_conflict';
  attempts: number;
  error?: string;
}
export interface ReviewCase {
  id: string;
  kind: 'mapping' | 'date' | 'conflict' | 'validation' | 'identity';
  title: string;
  reason: string;
  field?: Field;
  sourceId?: string;
  mappingId?: string;
  recordId?: string;
  value: string;
  options: string[];
  context: string;
  validationAttempts?: number;
}
export interface Decision {
  action: 'correct' | 'approve' | 'exclude' | 'ignore';
  value?: string;
  at: string;
}
export interface AuditEvent {
  id: string;
  at: string;
  kind: 'agent' | 'human' | 'integration' | 'system';
  title: string;
  detail: string;
  recordId?: string;
  before?: unknown;
  after?: unknown;
}
export type RunStatus =
  | 'queued'
  | 'mapping'
  | 'processing'
  | 'review'
  | 'delivering'
  | 'completed'
  | 'partial'
  | 'rolling_back'
  | 'rolled_back'
  | 'rollback_conflict'
  | 'error';
export interface Run {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  status: RunStatus;
  sources: Source[];
  mappings: Mapping[];
  records: RecordRow[];
  cases: ReviewCase[];
  decisions: Record<string, Decision>;
  excludedSources: string[];
  events: AuditEvent[];
  modelMode: string;
  demo: boolean;
  error?: string;
}
