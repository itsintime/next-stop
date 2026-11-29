import type { Scenario } from '../../src/types';
import { SCENARIO_BANK, scenarioForCapability } from '../practice-bank';

export type PracticeDifficulty = Scenario['difficulty'];
const levels: Record<PracticeDifficulty, number> = { 入门: 0, 中等: 1, 进阶: 2 };
const noScenarios: readonly Scenario[] = Object.freeze([]);

export interface PracticeCatalog {
  forTask(taskKey: string, preferredDifficulty?: PracticeDifficulty): readonly Scenario[];
  forCapability(taskKey: string, label: string, preferredDifficulty?: PracticeDifficulty): readonly Scenario[];
}

/** Official questions win duplicate IDs. Equal ranks keep the input order. */
export function createPracticeCatalog(scenarios: readonly Scenario[] = SCENARIO_BANK): PracticeCatalog {
  const byId = new Map<string, Scenario>();
  const byTask = new Map<string, Scenario[]>();
  for (const scenario of scenarios) {
    if (byId.has(scenario.id)) continue;
    byId.set(scenario.id, scenario);
    for (const tag of new Set(scenario.taskTags)) {
      const list = byTask.get(tag) ?? [];
      list.push(scenario);
      byTask.set(tag, list);
    }
  }

  const forTask: PracticeCatalog['forTask'] = (taskKey, difficulty) => {
    const list = byTask.get(taskKey);
    if (!list?.length) return noScenarios;
    if (!difficulty) return [...list];
    return [...list].sort(
      (a, b) => Math.abs(levels[a.difficulty] - levels[difficulty]) - Math.abs(levels[b.difficulty] - levels[difficulty]),
    );
  };

  return {
    forTask,
    forCapability(taskKey, label, difficulty) {
      const direct = forTask(taskKey, difficulty);
      if (direct.length || taskKey) return direct;
      // Legacy label lookup only for items without a stable key, and only
      // when the inferred question is actually in this catalog.
      const legacy = scenarioForCapability('', label);
      const present = legacy ? byId.get(legacy.id) : undefined;
      return present ? [present] : noScenarios;
    },
  };
}
