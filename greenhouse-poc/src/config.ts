export interface RunConfig {
  url?: string;
  jobPath: string;
  jobIndex: number;
  all: boolean;
  candidatePath: string;
  dryRun: boolean;
  headless: boolean;
  artifactsRoot: string;
}

export function loadConfig(argv: string[]): RunConfig {
  const args = new Map<string, string | boolean>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      args.set(key, true);
    } else {
      args.set(key, next);
      i++;
    }
  }

  const submitFlag =
    args.get('submit') === true ||
    args.get('no-dry-run') === true ||
    args.get('nodryrun') === true ||
    args.get('dry-run') === 'false';
  const dryRun = submitFlag ? false : (process.env.DRY_RUN ?? 'true').toLowerCase() !== 'false';

  let headless = (process.env.HEADLESS ?? 'false') === 'true';
  if (args.get('headless') === true) headless = true;
  if (args.get('headed') === true) headless = false;

  const jobIndexRaw = args.get('jobIndex') ?? args.get('index');
  const jobIndex =
    typeof jobIndexRaw === 'string'
      ? parseInt(jobIndexRaw, 10)
      : typeof jobIndexRaw === 'number'
        ? jobIndexRaw
        : 0;

  const all = args.get('all') === true;

  return {
    url: typeof args.get('url') === 'string' ? (args.get('url') as string) : undefined,
    jobPath: typeof args.get('job') === 'string' ? (args.get('job') as string) : 'job.json',
    jobIndex: isNaN(jobIndex) ? 0 : jobIndex,
    all,
    candidatePath:
      typeof args.get('candidate') === 'string' ? (args.get('candidate') as string) : 'candidate.json',
    dryRun,
    headless,
    artifactsRoot: 'artifacts',
  };
}
