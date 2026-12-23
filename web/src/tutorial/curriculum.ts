/**
 * 5-Module interactive bilingual curriculum for HyperCube4D Web.
 *
 * Every hands-on step uses verified `setupMoves` and `demoMoves` derived from
 * real `.mc4d` moves and `FORMULAS`, ensuring automated solvability verification.
 */
import type { Move } from '../engine';
import { getFormulaById, invertMoves } from './formulas';
import type { Lesson, LessonModule } from './schema';

function requireFormulaMoves(id: string): Move[] {
  const f = getFormulaById(id);
  if (!f) {
    throw new Error(`Missing formula referenced by curriculum: ${id}`);
  }
  return f.moves.map((m) => ({ ...m }));
}

// Short verified setups for intuitive guided solves
const SETUP_2X4_TWO_MOVES: Move[] = [
  { grip: 110, dir: 1, sliceMask: 1 },
  { grip: 157, dir: -1, sliceMask: 1 },
];

const SETUP_3X4_EDGE_TWO_MOVES: Move[] = [
  { grip: 129, dir: 1, sliceMask: 1 },
  { grip: 155, dir: -1, sliceMask: 1 },
];

const SETUP_3X4_CORNER_ONE_MOVE: Move[] = [
  { grip: 129, dir: -1, sliceMask: 1 },
];

const SETUP_3X4_FINALE_TWO_MOVES: Move[] = [
  { grip: 129, dir: 1, sliceMask: 1 },
  { grip: 22, dir: -1, sliceMask: 1 },
];

const HYPER_2X4_CYCLE = requireFormulaMoves('hyper-2x4-3-cycle');
const HYPER_2X4_TWIST = requireFormulaMoves('hyper-2x4-2-twist');
const EDGE_3_CYCLE = requireFormulaMoves('edge-3-cycle');
const CORNER_3_CYCLE = requireFormulaMoves('corner-3-cycle');
const CORNER_2_TWIST = requireFormulaMoves('corner-2-twist');
const HYPER_3X4_CYCLE = requireFormulaMoves('hyper-3x4-3-cycle');
const HYPER_3X4_TWIST = requireFormulaMoves('hyper-3x4-2-twist');

export const CURRICULUM_MODULES: readonly LessonModule[] = [
  // ---- Module 1: Basics & 4D Structure ----
  {
    id: 'm1',
    order: 1,
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'modules.m1.title',
    descKey: 'modules.m1.desc',
    accent: 'sky',
    lessons: [
      {
        id: 'm1-l1',
        moduleId: 'm1',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m1l1.title',
        summaryKey: 'lessons.m1l1.summary',
        estimatedMinutes: 2,
        steps: [
          {
            id: 'm1-l1-s1',
            titleKey: 'lessons.m1l1.steps.s1.title',
            descKey: 'lessons.m1l1.steps.s1.desc',
            tipKey: 'lessons.m1l1.steps.s1.tip',
            setupMoves: [],
            demoMoves: [],
            goal: { type: 'read' },
          },
          {
            id: 'm1-l1-s2',
            titleKey: 'lessons.m1l1.steps.s2.title',
            descKey: 'lessons.m1l1.steps.s2.desc',
            tipKey: 'lessons.m1l1.steps.s2.tip',
            setupMoves: [],
            demoMoves: [],
            focusColorCounts: [2],
            goal: { type: 'read' },
          },
          {
            id: 'm1-l1-s3',
            titleKey: 'lessons.m1l1.steps.s3.title',
            descKey: 'lessons.m1l1.steps.s3.desc',
            tipKey: 'lessons.m1l1.steps.s3.tip',
            setupMoves: [],
            demoMoves: [],
            focusColorCounts: [3],
            goal: { type: 'read' },
          },
          {
            id: 'm1-l1-s4',
            titleKey: 'lessons.m1l1.steps.s4.title',
            descKey: 'lessons.m1l1.steps.s4.desc',
            tipKey: 'lessons.m1l1.steps.s4.tip',
            setupMoves: [],
            demoMoves: [],
            focusColorCounts: [4],
            goal: { type: 'read' },
          },
        ],
      },
      {
        id: 'm1-l2',
        moduleId: 'm1',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m1l2.title',
        summaryKey: 'lessons.m1l2.summary',
        estimatedMinutes: 2,
        steps: [
          {
            id: 'm1-l2-s1',
            titleKey: 'lessons.m1l2.steps.s1.title',
            descKey: 'lessons.m1l2.steps.s1.desc',
            tipKey: 'lessons.m1l2.steps.s1.tip',
            setupMoves: [],
            demoMoves: [],
            goal: { type: 'centerCellChanged' },
          },
          {
            id: 'm1-l2-s2',
            titleKey: 'lessons.m1l2.steps.s2.title',
            descKey: 'lessons.m1l2.steps.s2.desc',
            tipKey: 'lessons.m1l2.steps.s2.tip',
            setupMoves: [],
            demoMoves: [{ grip: 129, dir: 1, sliceMask: 1 }],
            goal: { type: 'anyTwist' },
          },
        ],
      },
      {
        id: 'm1-l3',
        moduleId: 'm1',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m1l3.title',
        summaryKey: 'lessons.m1l3.summary',
        estimatedMinutes: 2,
        steps: [
          {
            id: 'm1-l3-s1',
            titleKey: 'lessons.m1l3.steps.s1.title',
            descKey: 'lessons.m1l3.steps.s1.desc',
            tipKey: 'lessons.m1l3.steps.s1.tip',
            setupMoves: SETUP_3X4_EDGE_TWO_MOVES,
            demoMoves: [],
            goal: { type: 'filterUsed' },
          },
          {
            id: 'm1-l3-s2',
            titleKey: 'lessons.m1l3.steps.s2.title',
            descKey: 'lessons.m1l3.steps.s2.desc',
            setupMoves: [],
            demoMoves: [],
            focusColorCounts: [2],
            goal: { type: 'read' },
          },
        ],
      },
    ],
  },

  // ---- Module 2: 2^4 Quick Solve ----
  {
    id: 'm2',
    order: 2,
    puzzleFile: '4-3-3_2.mc4d',
    puzzleBadge: '2⁴',
    titleKey: 'modules.m2.title',
    descKey: 'modules.m2.desc',
    accent: 'emerald',
    lessons: [
      {
        id: 'm2-l1',
        moduleId: 'm2',
        puzzleFile: '4-3-3_2.mc4d',
        titleKey: 'lessons.m2l1.title',
        summaryKey: 'lessons.m2l1.summary',
        estimatedMinutes: 2,
        steps: [
          {
            id: 'm2-l1-s1',
            titleKey: 'lessons.m2l1.steps.s1.title',
            descKey: 'lessons.m2l1.steps.s1.desc',
            tipKey: 'lessons.m2l1.steps.s1.tip',
            setupMoves: [],
            demoMoves: [],
            goal: { type: 'read' },
          },
          {
            id: 'm2-l1-s2',
            titleKey: 'lessons.m2l1.steps.s2.title',
            descKey: 'lessons.m2l1.steps.s2.desc',
            setupMoves: [],
            demoMoves: [{ grip: 110, dir: 1, sliceMask: 1 }],
            goal: { type: 'anyTwist' },
          },
        ],
      },
      {
        id: 'm2-l2',
        moduleId: 'm2',
        puzzleFile: '4-3-3_2.mc4d',
        titleKey: 'lessons.m2l2.title',
        summaryKey: 'lessons.m2l2.summary',
        estimatedMinutes: 3,
        steps: [
          {
            id: 'm2-l2-s1',
            titleKey: 'lessons.m2l2.steps.s1.title',
            descKey: 'lessons.m2l2.steps.s1.desc',
            tipKey: 'lessons.m2l2.steps.s1.tip',
            setupMoves: SETUP_2X4_TWO_MOVES,
            demoMoves: invertMoves(SETUP_2X4_TWO_MOVES),
            goal: { type: 'solved' },
          },
        ],
      },
      {
        id: 'm2-l3',
        moduleId: 'm2',
        puzzleFile: '4-3-3_2.mc4d',
        titleKey: 'lessons.m2l3.title',
        summaryKey: 'lessons.m2l3.summary',
        estimatedMinutes: 4,
        linkedFormulaId: 'hyper-2x4-3-cycle',
        steps: [
          {
            id: 'm2-l3-s1',
            titleKey: 'lessons.m2l3.steps.s1.title',
            descKey: 'lessons.m2l3.steps.s1.desc',
            tipKey: 'lessons.m2l3.steps.s1.tip',
            setupMoves: invertMoves(HYPER_2X4_CYCLE),
            demoMoves: HYPER_2X4_CYCLE,
            goal: { type: 'solved' },
            linkedFormulaId: 'hyper-2x4-3-cycle',
          },
          {
            id: 'm2-l3-s2',
            titleKey: 'lessons.m2l3.steps.s2.title',
            descKey: 'lessons.m2l3.steps.s2.desc',
            tipKey: 'lessons.m2l3.steps.s2.tip',
            setupMoves: invertMoves(HYPER_2X4_TWIST),
            demoMoves: HYPER_2X4_TWIST,
            goal: { type: 'solved' },
            linkedFormulaId: 'hyper-2x4-2-twist',
          },
        ],
      },
    ],
  },

  // ---- Module 3: 3^4 Stage 1 — 2c Edges ----
  {
    id: 'm3',
    order: 3,
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'modules.m3.title',
    descKey: 'modules.m3.desc',
    accent: 'amber',
    lessons: [
      {
        id: 'm3-l1',
        moduleId: 'm3',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m3l1.title',
        summaryKey: 'lessons.m3l1.summary',
        estimatedMinutes: 2,
        steps: [
          {
            id: 'm3-l1-s1',
            titleKey: 'lessons.m3l1.steps.s1.title',
            descKey: 'lessons.m3l1.steps.s1.desc',
            tipKey: 'lessons.m3l1.steps.s1.tip',
            setupMoves: [],
            demoMoves: [],
            focusColorCounts: [2],
            goal: { type: 'read' },
          },
          {
            id: 'm3-l1-s2',
            titleKey: 'lessons.m3l1.steps.s2.title',
            descKey: 'lessons.m3l1.steps.s2.desc',
            setupMoves: [],
            demoMoves: [{ grip: 129, dir: 1, sliceMask: 1 }],
            focusColorCounts: [2],
            goal: { type: 'anyTwist' },
          },
        ],
      },
      {
        id: 'm3-l2',
        moduleId: 'm3',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m3l2.title',
        summaryKey: 'lessons.m3l2.summary',
        estimatedMinutes: 3,
        steps: [
          {
            id: 'm3-l2-s1',
            titleKey: 'lessons.m3l2.steps.s1.title',
            descKey: 'lessons.m3l2.steps.s1.desc',
            tipKey: 'lessons.m3l2.steps.s1.tip',
            setupMoves: SETUP_3X4_EDGE_TWO_MOVES,
            demoMoves: invertMoves(SETUP_3X4_EDGE_TWO_MOVES),
            focusColorCounts: [2],
            goal: { type: 'colorCountSolved', colorCount: 2 },
          },
        ],
      },
      {
        id: 'm3-l3',
        moduleId: 'm3',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m3l3.title',
        summaryKey: 'lessons.m3l3.summary',
        estimatedMinutes: 4,
        linkedFormulaId: 'edge-3-cycle',
        steps: [
          {
            id: 'm3-l3-s1',
            titleKey: 'lessons.m3l3.steps.s1.title',
            descKey: 'lessons.m3l3.steps.s1.desc',
            tipKey: 'lessons.m3l3.steps.s1.tip',
            setupMoves: invertMoves(EDGE_3_CYCLE),
            demoMoves: EDGE_3_CYCLE,
            focusColorCounts: [2],
            goal: { type: 'colorCountSolved', colorCount: 2 },
            linkedFormulaId: 'edge-3-cycle',
          },
        ],
      },
    ],
  },

  // ---- Module 4: 3^4 Stage 2 — 3c Face-Corners ----
  {
    id: 'm4',
    order: 4,
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'modules.m4.title',
    descKey: 'modules.m4.desc',
    accent: 'violet',
    lessons: [
      {
        id: 'm4-l1',
        moduleId: 'm4',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m4l1.title',
        summaryKey: 'lessons.m4l1.summary',
        estimatedMinutes: 2,
        steps: [
          {
            id: 'm4-l1-s1',
            titleKey: 'lessons.m4l1.steps.s1.title',
            descKey: 'lessons.m4l1.steps.s1.desc',
            tipKey: 'lessons.m4l1.steps.s1.tip',
            setupMoves: [],
            demoMoves: [],
            focusColorCounts: [3],
            goal: { type: 'read' },
          },
          {
            id: 'm4-l1-s2',
            titleKey: 'lessons.m4l1.steps.s2.title',
            descKey: 'lessons.m4l1.steps.s2.desc',
            setupMoves: SETUP_3X4_CORNER_ONE_MOVE,
            demoMoves: invertMoves(SETUP_3X4_CORNER_ONE_MOVE),
            focusColorCounts: [3],
            goal: { type: 'colorCountSolved', colorCount: 3 },
          },
        ],
      },
      {
        id: 'm4-l2',
        moduleId: 'm4',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m4l2.title',
        summaryKey: 'lessons.m4l2.summary',
        estimatedMinutes: 4,
        linkedFormulaId: 'corner-3-cycle',
        steps: [
          {
            id: 'm4-l2-s1',
            titleKey: 'lessons.m4l2.steps.s1.title',
            descKey: 'lessons.m4l2.steps.s1.desc',
            tipKey: 'lessons.m4l2.steps.s1.tip',
            setupMoves: invertMoves(CORNER_3_CYCLE),
            demoMoves: CORNER_3_CYCLE,
            focusColorCounts: [3],
            goal: { type: 'colorCountSolved', colorCount: 3 },
            linkedFormulaId: 'corner-3-cycle',
          },
        ],
      },
      {
        id: 'm4-l3',
        moduleId: 'm4',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m4l3.title',
        summaryKey: 'lessons.m4l3.summary',
        estimatedMinutes: 4,
        linkedFormulaId: 'corner-2-twist',
        steps: [
          {
            id: 'm4-l3-s1',
            titleKey: 'lessons.m4l3.steps.s1.title',
            descKey: 'lessons.m4l3.steps.s1.desc',
            tipKey: 'lessons.m4l3.steps.s1.tip',
            setupMoves: invertMoves(CORNER_2_TWIST),
            demoMoves: CORNER_2_TWIST,
            focusColorCounts: [3],
            goal: { type: 'colorCountSolved', colorCount: 3 },
            linkedFormulaId: 'corner-2-twist',
          },
        ],
      },
    ],
  },

  // ---- Module 5: 3^4 Endgame — 4c Hyper-Corners ----
  {
    id: 'm5',
    order: 5,
    puzzleFile: '4-3-3_3.mc4d',
    puzzleBadge: '3⁴',
    titleKey: 'modules.m5.title',
    descKey: 'modules.m5.desc',
    accent: 'rose',
    lessons: [
      {
        id: 'm5-l1',
        moduleId: 'm5',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m5l1.title',
        summaryKey: 'lessons.m5l1.summary',
        estimatedMinutes: 4,
        linkedFormulaId: 'hyper-3x4-3-cycle',
        steps: [
          {
            id: 'm5-l1-s1',
            titleKey: 'lessons.m5l1.steps.s1.title',
            descKey: 'lessons.m5l1.steps.s1.desc',
            tipKey: 'lessons.m5l1.steps.s1.tip',
            setupMoves: invertMoves(HYPER_3X4_CYCLE),
            demoMoves: HYPER_3X4_CYCLE,
            focusColorCounts: [4],
            goal: { type: 'colorCountSolved', colorCount: 4 },
            linkedFormulaId: 'hyper-3x4-3-cycle',
          },
        ],
      },
      {
        id: 'm5-l2',
        moduleId: 'm5',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m5l2.title',
        summaryKey: 'lessons.m5l2.summary',
        estimatedMinutes: 4,
        linkedFormulaId: 'hyper-3x4-2-twist',
        steps: [
          {
            id: 'm5-l2-s1',
            titleKey: 'lessons.m5l2.steps.s1.title',
            descKey: 'lessons.m5l2.steps.s1.desc',
            tipKey: 'lessons.m5l2.steps.s1.tip',
            setupMoves: invertMoves(HYPER_3X4_TWIST),
            demoMoves: HYPER_3X4_TWIST,
            focusColorCounts: [4],
            goal: { type: 'colorCountSolved', colorCount: 4 },
            linkedFormulaId: 'hyper-3x4-2-twist',
          },
        ],
      },
      {
        id: 'm5-l3',
        moduleId: 'm5',
        puzzleFile: '4-3-3_3.mc4d',
        titleKey: 'lessons.m5l3.title',
        summaryKey: 'lessons.m5l3.summary',
        estimatedMinutes: 3,
        steps: [
          {
            id: 'm5-l3-s1',
            titleKey: 'lessons.m5l3.steps.s1.title',
            descKey: 'lessons.m5l3.steps.s1.desc',
            tipKey: 'lessons.m5l3.steps.s1.tip',
            setupMoves: [],
            demoMoves: [],
            goal: { type: 'read' },
          },
          {
            id: 'm5-l3-s2',
            titleKey: 'lessons.m5l3.steps.s2.title',
            descKey: 'lessons.m5l3.steps.s2.desc',
            setupMoves: SETUP_3X4_FINALE_TWO_MOVES,
            demoMoves: invertMoves(SETUP_3X4_FINALE_TWO_MOVES),
            goal: { type: 'solved' },
          },
        ],
      },
    ],
  },
];

export const ALL_LESSONS: readonly Lesson[] = CURRICULUM_MODULES.flatMap((m) => m.lessons);

export function getLessonById(id: string): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}

export function getModuleById(id: string): LessonModule | undefined {
  return CURRICULUM_MODULES.find((m) => m.id === id);
}
