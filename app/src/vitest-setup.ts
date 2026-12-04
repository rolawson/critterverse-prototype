import { beforeEach } from 'vitest';

// The long simulation tests run synchronously and vitest doesn't yield between tests, so a run of them in one file outlasts
// its fixed 60 s message timeout ("Timeout calling onTaskUpdate") on GitHub's two-core runners; one loop turn before each test lets those messages be answered.
beforeEach(() => new Promise<void>((r) => setTimeout(r, 0)));
