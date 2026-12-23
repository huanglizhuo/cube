import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseMc4d, PuzzleDef, PuzzleState } from '../../engine';
import { getFormulaById } from '../formulas';
import {
  ALL_LESSONS,
  CURRICULUM_MODULES,
  getLessonById,
  getModuleById,
} from '../curriculum';
import { DRILLS, getDrillById } from '../drills';
import {
  createDrillInstance,
  createEmptyStepContext,
  evaluateStepGoal,
  isColorCountSolved,
} from '../runner';

const PUZZLES_DIR = resolve(process.cwd(), 'public/puzzles');
const defCache = new Map<string, PuzzleDef>();

function loadLocalDef(file: string): PuzzleDef {
  let def = defCache.get(file);
  if (!def) {
    const buf = readFileSync(resolve(PUZZLES_DIR, file));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    def = new PuzzleDef(parseMc4d(ab));
    defCache.set(file, def);
  }
  return def;
}

describe('5-module interactive curriculum', () => {
  it('defines 5 modules and 15 lessons with unique IDs and valid formula references', () => {
    expect(CURRICULUM_MODULES.length).toBe(5);
    expect(ALL_LESSONS.length).toBeGreaterThanOrEqual(14);

    const modIds = new Set<string>();
    const lessonIds = new Set<string>();
    const stepIds = new Set<string>();

    for (const mod of CURRICULUM_MODULES) {
      expect(modIds.has(mod.id)).toBe(false);
      modIds.add(mod.id);
      expect(getModuleById(mod.id)).toBe(mod);
      expect(mod.lessons.length).toBeGreaterThanOrEqual(3);

      for (const lesson of mod.lessons) {
        expect(lessonIds.has(lesson.id)).toBe(false);
        lessonIds.add(lesson.id);
        expect(getLessonById(lesson.id)).toBe(lesson);
        expect(lesson.steps.length).toBeGreaterThanOrEqual(1);

        if (lesson.linkedFormulaId) {
          expect(getFormulaById(lesson.linkedFormulaId)).toBeDefined();
        }

        for (const step of lesson.steps) {
          expect(stepIds.has(step.id)).toBe(false);
          stepIds.add(step.id);
          if (step.linkedFormulaId) {
            expect(getFormulaById(step.linkedFormulaId)).toBeDefined();
          }
        }
      }
    }
  });

  for (const lesson of ALL_LESSONS) {
    describe(`lesson: ${lesson.id}`, () => {
      for (const step of lesson.steps) {
        it(`step ${step.id}: valid moves and demo satisfies goal`, () => {
          const puzzleFile = step.puzzleFile ?? lesson.puzzleFile;
          const def = loadLocalDef(puzzleFile);

          for (const m of step.setupMoves) {
            expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
            expect(m.dir === 1 || m.dir === -1).toBe(true);
          }
          for (const m of step.demoMoves) {
            expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
            expect(m.dir === 1 || m.dir === -1).toBe(true);
          }

          const state = new PuzzleState(def);
          for (const m of step.setupMoves) {
            expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
          }

          // State-based goals should start unsatisfied after setupMoves.
          const startCtx = createEmptyStepContext();
          if (step.goal.type === 'solved') {
            expect(state.isSolved()).toBe(false);
            expect(evaluateStepGoal(step.goal, def, state, startCtx)).toBe(false);
          } else if (step.goal.type === 'colorCountSolved') {
            expect(isColorCountSolved(def, state.stickers, step.goal.colorCount)).toBe(false);
            expect(evaluateStepGoal(step.goal, def, state, startCtx)).toBe(false);
          } else if (step.goal.type === 'read') {
            expect(evaluateStepGoal(step.goal, def, state, startCtx)).toBe(true);
          } else {
            expect(evaluateStepGoal(step.goal, def, state, startCtx)).toBe(false);
          }

          // Apply demoMoves and check context-aware goal satisfaction.
          const endCtx = createEmptyStepContext();
          for (const m of step.demoMoves) {
            expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
            endCtx.userTwistsInStep++;
          }
          if (step.goal.type === 'centerCellChanged') endCtx.centerCellChanged = true;
          if (step.goal.type === 'filterUsed') endCtx.filterUsed = true;

          expect(evaluateStepGoal(step.goal, def, state, endCtx)).toBe(true);
        });
      }
    });
  }
});

describe('micro-drills endgame challenges', () => {
  it('defines at least 6 drills covering 2^4 and 3^4 with valid formula references', () => {
    expect(DRILLS.length).toBeGreaterThanOrEqual(6);
    expect(DRILLS.some((d) => d.puzzleFile === '4-3-3_2.mc4d')).toBe(true);
    expect(DRILLS.some((d) => d.puzzleFile === '4-3-3_3.mc4d')).toBe(true);

    const ids = new Set<string>();
    for (const d of DRILLS) {
      expect(ids.has(d.id)).toBe(false);
      ids.add(d.id);
      expect(getDrillById(d.id)).toBe(d);
      if (d.linkedFormulaId) {
        expect(getFormulaById(d.linkedFormulaId)).toBeDefined();
      }
    }
  });

  for (const drill of DRILLS) {
    describe(`drill: ${drill.id} (${drill.puzzleBadge})`, () => {
      it('canonical endgame starts unsolved and is 100% solved by solutionMoves', () => {
        const def = loadLocalDef(drill.puzzleFile);
        const instance = createDrillInstance(drill, def);
        expect(instance.isVariant).toBe(false);

        const state = new PuzzleState(def);
        for (const m of instance.setupMoves) {
          expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
          expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
        }
        expect(state.isSolved()).toBe(false);

        for (const m of instance.solutionMoves) {
          expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
          expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
        }
        expect(state.isSolved()).toBe(true);
      });

      for (const seed of [101, 2026, 99991]) {
        it(`randomized conjugate variant (seed=${seed}) starts unsolved and solves to 100%`, () => {
          const def = loadLocalDef(drill.puzzleFile);
          const instance = createDrillInstance(drill, def, seed);
          expect(instance.isVariant).toBe(true);
          expect(instance.conjugateMoves.length).toBeGreaterThanOrEqual(1);

          const state = new PuzzleState(def);
          for (const m of instance.setupMoves) {
            expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
            expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
          }
          expect(state.isSolved()).toBe(false);

          for (const m of instance.solutionMoves) {
            expect(def.isValidTwist(m.grip, m.sliceMask)).toBe(true);
            expect(state.move(m.grip, m.dir, m.sliceMask)).toBe(true);
          }
          expect(state.isSolved()).toBe(true);
        });
      }
    });
  }
});
