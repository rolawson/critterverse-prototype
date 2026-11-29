// YB (Rob, 11/29): every thing goes on the dashboard, or on a list for later.

import { describe, expect, it } from 'vitest';
import { NOT_THINGS, ON_DASHBOARD_LATER, SHOWN_WITH, dashboardKinds, notOnDashboard } from './on-dashboard.ts';
import type { KindName } from './types.ts';
import { KIND_DEFS } from './world.ts';

const all = Object.keys(KIND_DEFS) as KindName[];
const keys = (o: object) => Object.keys(o) as KindName[];

describe('every kind is on the dashboard or on a list for later', () => {
  it('has a place for every kind', () => {
    const on = dashboardKinds();
    const missing = all.filter((k) => !on.has(k) && !(k in SHOWN_WITH) && !(k in NOT_THINGS) && !(k in ON_DASHBOARD_LATER));
    expect(missing, `${missing.join(', ')}: Rob, 11/29: every thing goes on the dashboard. Put it in the full room so status/build.mjs shows it, or add it to ON_DASHBOARD_LATER in on-dashboard.ts with the pass that brings it`).toEqual([]);
  });

  it('has no kind in two places, and no stale or unknown entries', () => {
    const on = dashboardKinds();
    const lists = { SHOWN_WITH: keys(SHOWN_WITH), NOT_THINGS: keys(NOT_THINGS), ON_DASHBOARD_LATER: keys(ON_DASHBOARD_LATER) };
    const stale: string[] = [];
    for (const [name, ks] of Object.entries(lists)) {
      for (const k of ks) {
        if (!all.includes(k)) stale.push(`${k} in ${name} is not a kind any more: take it off the list`);
        else if (on.has(k)) stale.push(`${k} in ${name}: it is on the dashboard now (or gone): take it off the list`);
      }
    }
    const seen = new Map<string, string>();
    for (const [name, ks] of Object.entries(lists)) for (const k of ks) {
      if (seen.has(k)) stale.push(`${k} is in both ${seen.get(k)} and ${name}`); else seen.set(k, name);
    }
    expect(stale).toEqual([]);
  });

  it('shows a SHOWN_WITH kind on a card that is on the dashboard', () => {
    const on = dashboardKinds();
    for (const [k, v] of Object.entries(SHOWN_WITH)) expect(on.has(v!.on), `${k} is shown with ${v!.on}, which has no card`).toBe(true);
  });

  it('lists the later kinds for the things tab', () => {
    expect(notOnDashboard().map((r) => r.kind).sort()).toEqual(keys(ON_DASHBOARD_LATER).sort());
  });
});
