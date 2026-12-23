/**
 * Typed schemas for the interactive 5-module curriculum and endgame micro-drills.
 *
 * Zero DOM, React, or Three.js dependencies.
 */
import type { Move } from '../engine';

export type CurriculumPuzzleFile = '4-3-3_2.mc4d' | '4-3-3_3.mc4d';

export type StepGoal =
  | { type: 'read' }
  | { type: 'solved' }
  | { type: 'colorCountSolved'; colorCount: number }
  | { type: 'anyTwist' }
  | { type: 'centerCellChanged' }
  | { type: 'filterUsed' };

export interface StepEvalContext {
  userTwistsInStep: number;
  centerCellChanged: boolean;
  filterUsed: boolean;
}

export interface LessonStep {
  id: string;
  titleKey: string;
  descKey: string;
  /** Optional 3D -> 4D transfer tip displayed in a callout box */
  tipKey?: string;
  /** Optional puzzle override; defaults to parent lesson.puzzleFile */
  puzzleFile?: CurriculumPuzzleFile;
  /** Moves applied to a solved cube to construct the step's starting state */
  setupMoves: Move[];
  /** Verified move sequence demonstrating/solving the step */
  demoMoves: Move[];
  /** Automatic Piece Filter color counts applied on step entry (e.g. [2] for 2c edges) */
  focusColorCounts?: number[];
  /** Automatic unsolved-only filter toggle applied on step entry */
  focusUnsolvedOnly?: boolean;
  /** Completion criterion evaluated live after every user interaction */
  goal: StepGoal;
  /** Optional formula link opening directly in Formula Sandbox */
  linkedFormulaId?: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  puzzleFile: CurriculumPuzzleFile;
  titleKey: string;
  summaryKey: string;
  estimatedMinutes: number;
  linkedFormulaId?: string;
  steps: LessonStep[];
}

export type ModuleAccent = 'sky' | 'emerald' | 'amber' | 'violet' | 'rose';

export interface LessonModule {
  id: string;
  order: number;
  puzzleFile: CurriculumPuzzleFile;
  puzzleBadge: '2⁴' | '3⁴';
  titleKey: string;
  descKey: string;
  accent: ModuleAccent;
  lessons: Lesson[];
}

export type DrillDifficulty = 'warmup' | 'easy' | 'medium' | 'challenge';

export interface Drill {
  id: string;
  moduleId: string;
  puzzleFile: CurriculumPuzzleFile;
  puzzleBadge: '2⁴' | '3⁴';
  difficulty: DrillDifficulty;
  titleKey: string;
  descKey: string;
  hintKey: string;
  /** Moves applied to solved state to construct canonical endgame */
  canonicalSetup: Move[];
  /** Verified sequence solving canonical endgame back to solved */
  canonicalSolution: Move[];
  /** Optional linked formula in FORMULAS for "Hint: View Formula" */
  linkedFormulaId?: string;
  /** Optional Piece Filter color counts applied automatically */
  focusColorCounts?: number[];
  /** Reference move count for canonical solve */
  parMoves: number;
  /** Optional pool of conjugate moves for randomized variants */
  conjugatePool?: Move[];
}

export interface DrillInstance {
  drillId: string;
  variantSeed: number | null;
  isVariant: boolean;
  conjugateMoves: Move[];
  setupMoves: Move[];
  solutionMoves: Move[];
}
