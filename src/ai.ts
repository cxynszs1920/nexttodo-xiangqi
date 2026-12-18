/**
 * 简易中国象棋 AI：negamax + alpha-beta 剪枝 + 着法排序。
 * 三档难度对应不同搜索深度与随机性。
 */
import {
  applyMove,
  col,
  legalMoves,
  other,
  row,
  type Board,
  type Move,
  type Piece,
  type PieceType,
  type Side,
} from "./xiangqi";

export type Difficulty = "easy" | "medium" | "hard";

/** 子力价值（厘兵制近似）。 */
const VALUE: Record<PieceType, number> = {
  king: 100000,
  rook: 900,
  cannon: 450,
  horse: 400,
  elephant: 200,
  advisor: 200,
  pawn: 100,
};

/** 兵的位置价值：越靠近对方底线越值钱（idx 以红方视角行号计）。 */
function pawnAdvance(side: Side, r: number): number {
  return side === "red" ? 9 - r : r;
}

/** 评估：子力 + 简单位置分。返回对 side 有利的分数。 */
function evaluate(board: Board, side: Side): number {
  let score = 0;
  for (let i = 0; i < 90; i++) {
    const p = board[i];
    if (!p) continue;
    let v = VALUE[p.type];
    const r = row(i);
    const c = col(i);
    if (p.type === "pawn") {
      v += pawnAdvance(p.side, r) * (r >= 3 && r <= 6 ? 12 : 6);
      if (c === 0 || c === 8) v += 4;
    } else if (p.type === "horse" || p.type === "cannon") {
      v += (4 - Math.abs(c - 4)) * 4;
    } else if (p.type === "rook") {
      if (c === 0 || c === 8) v += 6;
    }
    score += p.side === side ? v : -v;
  }
  return score;
}

/** MVV-LVA：优先吃大子、用小子吃，提升剪枝。 */
function moveScore(board: Board, m: Move): number {
  let s = 0;
  if (m.captured) s += VALUE[m.captured.type] * 10 - VALUE[m.piece];
  // 兵过河推进优先
  if (m.piece === "pawn") s += pawnAdvance(board[m.from]?.side ?? "red", row(m.to)) * 2;
  return s;
}

function orderMoves(board: Board, moves: Move[]): Move[] {
  return moves.sort((a, b) => moveScore(board, b) - moveScore(board, a));
}

const MATE = 1000000;

/** negamax：返回对当前 side 的最优分。ply 用于让杀棋越早越好。 */
function negamax(board: Board, side: Side, depth: number, alpha: number, beta: number, ply: number): number {
  const moves = legalMoves(board, side);
  if (moves.length === 0) {
    // 将死或困毙都算负；越早被将死分越差。
    return -(MATE - ply);
  }
  if (depth <= 0) return evaluate(board, side);

  let best = -Infinity;
  for (const m of orderMoves(board, moves)) {
    const next = applyMove(board, m);
    const score = -negamax(next, other(side), depth - 1, -beta, -alpha, ply + 1);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break; // 剪枝
  }
  return best;
}

/**
 * 选着。难度映射：
 * - easy：深度 1，从前几名里随机，会犯小错
 * - medium：深度 2
 * - hard：深度 3，最深
 * 返回 null 表示已无棋可走。
 */
export function chooseMove(board: Board, side: Side, difficulty: Difficulty): Move | null {
  const moves = legalMoves(board, side);
  if (!moves.length) return null;
  const ordered = orderMoves(board, moves.slice());

  if (difficulty === "easy") {
    // 取评分前 30% 的着法随机，既有基本判断又留破绽。
    const pool = ordered.slice(0, Math.max(1, Math.ceil(ordered.length * 0.3)));
    return pool[Math.floor(Math.random() * pool.length)] ?? ordered[0];
  }

  const depth = difficulty === "hard" ? 3 : 2;
  let best = -Infinity;
  let bestMove: Move = ordered[0];
  let alpha = -Infinity;
  for (const m of ordered) {
    const next = applyMove(board, m);
    const score = -negamax(next, other(side), depth - 1, -Infinity, -alpha, 1);
    if (score > best) {
      best = score;
      bestMove = m;
    }
    if (best > alpha) alpha = best;
  }
  return bestMove;
}

/** 供外部复用：把着法转成可序列化的记录。 */
export function toRecord(m: Move): { from: number; to: number; piece: PieceType; captured: Piece | null } {
  return { from: m.from, to: m.to, piece: m.piece, captured: m.captured };
}
