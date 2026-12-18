/**
 * 中国象棋规则引擎：棋盘表示、着法生成、合法性、将军/将死、记谱。
 * 纯逻辑，无 DOM 依赖，供界面与 AI 共用。
 *
 * 棋盘为一维数组，长度 90，index = row * 9 + col。
 * row 0..4 为黑方（上），row 5..9 为红方（下）。红方前进方向为 row - 1。
 */

export type Side = "red" | "black";
export type PieceType = "king" | "advisor" | "elephant" | "horse" | "rook" | "cannon" | "pawn";

export interface Piece {
  /** 稳定 id，用于界面追踪棋子与走子动画。 */
  id: string;
  type: PieceType;
  side: Side;
}

export type Board = (Piece | null)[];

export interface Move {
  from: number;
  to: number;
  captured: Piece | null;
  piece: PieceType;
}

export interface GameStatus {
  over: boolean;
  winner: Side | null;
  inCheck: boolean;
  reason: "checkmate" | "stalemate" | "draw" | null;
  moves: Move[];
}

export const col = (i: number): number => i % 9;
export const row = (i: number): number => Math.floor(i / 9);
export const idx = (r: number, c: number): number => r * 9 + c;
const inBoard = (r: number, c: number): boolean => r >= 0 && r < 10 && c >= 0 && c < 9;

export const PIECE_LABEL: Record<PieceType, { red: string; black: string; en: string }> = {
  king: { red: "帅", black: "将", en: "K" },
  advisor: { red: "仕", black: "士", en: "A" },
  elephant: { red: "相", black: "象", en: "E" },
  horse: { red: "马", black: "马", en: "H" },
  rook: { red: "车", black: "车", en: "R" },
  cannon: { red: "炮", black: "炮", en: "C" },
  pawn: { red: "兵", black: "卒", en: "P" },
};

/** 初始棋盘。棋子 id 由初始位置确定，重放存档时保持稳定。 */
export function initialBoard(): Board {
  const b: Board = Array(90).fill(null);
  const back: PieceType[] = ["rook", "horse", "elephant", "advisor", "king", "advisor", "elephant", "horse", "rook"];
  back.forEach((t, c) => {
    b[idx(0, c)] = { id: `b0-${c}`, type: t, side: "black" };
    b[idx(9, c)] = { id: `r9-${c}`, type: t, side: "red" };
  });
  b[idx(2, 1)] = { id: "b2-1", type: "cannon", side: "black" };
  b[idx(2, 7)] = { id: "b2-7", type: "cannon", side: "black" };
  b[idx(7, 1)] = { id: "r7-1", type: "cannon", side: "red" };
  b[idx(7, 7)] = { id: "r7-7", type: "cannon", side: "red" };
  for (const c of [0, 2, 4, 6, 8]) {
    b[idx(3, c)] = { id: `b3-${c}`, type: "pawn", side: "black" };
    b[idx(6, c)] = { id: `r6-${c}`, type: "pawn", side: "red" };
  }
  return b;
}

export function other(side: Side): Side {
  return side === "red" ? "black" : "red";
}

function inPalace(side: Side, r: number, c: number): boolean {
  return c >= 3 && c <= 5 && (side === "black" ? r >= 0 && r <= 2 : r >= 7 && r <= 9);
}

function onOwnSide(side: Side, r: number): boolean {
  return side === "black" ? r <= 4 : r >= 5;
}

export function findKing(board: Board, side: Side): number {
  for (let i = 0; i < 90; i++) {
    const p = board[i];
    if (p && p.type === "king" && p.side === side) return i;
  }
  return -1;
}

/** 着法生成：不考虑走后自己被将军（伪合法）。 */
export function pseudoMoves(board: Board, from: number): Move[] {
  const p = board[from];
  if (!p) return [];
  const r = row(from);
  const c = col(from);
  const side = p.side;
  const forward = side === "red" ? -1 : 1;
  const moves: Move[] = [];
  const add = (tr: number, tc: number): void => {
    if (!inBoard(tr, tc)) return;
    const to = idx(tr, tc);
    const target = board[to];
    if (target && target.side === side) return;
    moves.push({ from, to, captured: target, piece: p.type });
  };

  switch (p.type) {
    case "king": {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tr = r + dr;
        const tc = c + dc;
        if (inPalace(side, tr, tc)) add(tr, tc);
      }
      // 白脸将：同列直通且中间无子，可直取对方将。
      let tr = r + forward;
      while (inBoard(tr, c)) {
        const t = board[idx(tr, c)];
        if (t) {
          if (t.type === "king" && t.side !== side) {
            moves.push({ from, to: idx(tr, c), captured: t, piece: "king" });
          }
          break;
        }
        tr += forward;
      }
      break;
    }
    case "advisor": {
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const tr = r + dr;
        const tc = c + dc;
        if (inPalace(side, tr, tc)) add(tr, tc);
      }
      break;
    }
    case "elephant": {
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const tr = r + dr;
        const tc = c + dc;
        const eyeR = r + dr / 2;
        const eyeC = c + dc / 2;
        if (!inBoard(tr, tc) || !onOwnSide(side, tr)) continue;
        if (board[idx(eyeR, eyeC)]) continue; // 塞象眼
        add(tr, tc);
      }
      break;
    }
    case "horse": {
      // dr, dc 为日字落脚点偏移；lr, lc 为马腿位置偏移。
      const steps: [number, number, number, number][] = [
        [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1],
      ];
      for (const [dr, dc, lr, lc] of steps) {
        const legR = r + lr;
        const legC = c + lc;
        if (!inBoard(legR, legC) || board[idx(legR, legC)]) continue; // 蹩马腿
        add(r + dr, c + dc);
      }
      break;
    }
    case "rook":
    case "cannon": {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let tr = r + dr;
        let tc = c + dc;
        let jumped = false;
        while (inBoard(tr, tc)) {
          const to = idx(tr, tc);
          const t = board[to];
          if (p.type === "rook") {
            if (!t) {
              moves.push({ from, to, captured: null, piece: "rook" });
            } else {
              if (t.side !== side) moves.push({ from, to, captured: t, piece: "rook" });
              break;
            }
          } else if (!jumped) {
            if (!t) {
              moves.push({ from, to, captured: null, piece: "cannon" });
            } else {
              jumped = true; // 找到炮架
            }
          } else if (t) {
            if (t.side !== side) moves.push({ from, to, captured: t, piece: "cannon" });
            break;
          }
          tr += dr;
          tc += dc;
        }
      }
      break;
    }
    case "pawn": {
      add(r + forward, c);
      const crossed = side === "red" ? r <= 4 : r >= 5; // 已过河
      if (crossed) {
        add(r, c - 1);
        add(r, c + 1);
      }
      break;
    }
  }
  return moves;
}

/** 反向检测：target 格是否被 by 方攻击。比遍历所有敌方着法快得多。 */
export function isAttacked(board: Board, target: number, by: Side): boolean {
  const tr = row(target);
  const tc = col(target);

  // 车、将（白脸将）、炮：四个正交方向，按遇到的第 1/2 个子判断。
  for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let r = tr + dr;
    let c = tc + dc;
    let count = 0;
    while (inBoard(r, c)) {
      const p = board[idx(r, c)];
      if (p) {
        count++;
        if (p.side === by) {
          if (count === 1 && (p.type === "rook" || p.type === "king")) return true;
          if (count === 2 && p.type === "cannon") return true;
        }
        if (count >= 2) break;
      }
      r += dr;
      c += dc;
    }
  }

  // 马：从 target 反推马的可能位置，并核对马腿。
  const horseSteps: [number, number, number, number][] = [
    [-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
    [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1],
  ];
  for (const [dr, dc, lr, lc] of horseSteps) {
    const hr = tr + dr;
    const hc = tc + dc;
    if (!inBoard(hr, hc)) continue;
    const hp = board[idx(hr, hc)];
    if (!hp || hp.side !== by || hp.type !== "horse") continue;
    const legR = tr + lr;
    const legC = tc + lc;
    if (inBoard(legR, legC) && !board[idx(legR, legC)]) return true;
  }

  // 兵/卒：沿 by 方前进方向位于 target 后方一格，可前进吃；过河后还可横吃。
  const pawnRow = by === "red" ? tr + 1 : tr - 1;
  if (inBoard(pawnRow, tc)) {
    const p = board[idx(pawnRow, tc)];
    if (p && p.side === by && p.type === "pawn") return true;
  }
  const pawnCrossed = by === "red" ? tr <= 4 : tr >= 5;
  if (pawnCrossed) {
    for (const pc of [tc - 1, tc + 1]) {
      if (!inBoard(tr, pc)) continue;
      const p = board[idx(tr, pc)];
      if (p && p.side === by && p.type === "pawn") return true;
    }
  }

  // 士：九宫内斜走一格。
  for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const ar = tr + dr;
    const ac = tc + dc;
    if (!inBoard(ar, ac)) continue;
    const p = board[idx(ar, ac)];
    if (p && p.side === by && p.type === "advisor" && inPalace(by, ar, ac)) return true;
  }

  // 象：田字落脚，象眼须空，且不能过河。
  for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
    const er = tr + dr;
    const ec = tc + dc;
    if (!inBoard(er, ec)) continue;
    const p = board[idx(er, ec)];
    if (p && p.side === by && p.type === "elephant" && onOwnSide(by, er)) {
      if (!board[idx(tr + dr / 2, tc + dc / 2)]) return true;
    }
  }

  return false;
}

export function isInCheck(board: Board, side: Side): boolean {
  const k = findKing(board, side);
  return k < 0 || isAttacked(board, k, other(side));
}

/** 合法着法：走完后己方将不能处于被攻击状态。 */
export function legalMoves(board: Board, side: Side): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < 90; i++) {
    const p = board[i];
    if (!p || p.side !== side) continue;
    for (const m of pseudoMoves(board, i)) {
      if (!isInCheck(applyMove(board, m), side)) out.push(m);
    }
  }
  return out;
}

/** 返回新棋盘，不修改入参。id 随棋子保留。 */
export function applyMove(board: Board, move: Move): Board {
  const next = board.slice();
  const p = next[move.from];
  if (!p) return next;
  next[move.from] = null;
  next[move.to] = { ...p };
  return next;
}

/** 局面判定。halfmoveClock 为无吃子且无兵动的半回合数，达到 120 判和。 */
export function gameStatus(board: Board, sideToMove: Side, halfmoveClock = 0): GameStatus {
  const moves = legalMoves(board, sideToMove);
  const inCheck = isInCheck(board, sideToMove);
  if (moves.length === 0) {
    return {
      over: true,
      winner: other(sideToMove),
      inCheck,
      reason: inCheck ? "checkmate" : "stalemate",
      moves,
    };
  }
  if (halfmoveClock >= 120) {
    return { over: true, winner: null, inCheck, reason: "draw", moves };
  }
  return { over: false, winner: null, inCheck, reason: null, moves };
}

const cnNum = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const fileLabel = (side: Side, c: number): string => {
  const n = side === "red" ? 9 - c : c + 1;
  return side === "red" ? cnNum[n] : String(n);
};

/** 中文记谱。车/炮/兵/将以步数记进退，马/相/士以目标列记进退。 */
export function moveNotation(board: Board, move: Move): string {
  const p = board[move.from];
  if (!p) return "";
  const fr = row(move.from);
  const tr = row(move.to);
  const side = p.side;
  const name = PIECE_LABEL[p.type][side];
  const fromFile = fileLabel(side, col(move.from));
  const toFile = fileLabel(side, col(move.to));
  if (fr === tr) return `${name}${fromFile}平${toFile}`;
  const forward = side === "red" ? tr < fr : tr > fr;
  const verb = forward ? "进" : "退";
  if (p.type === "horse" || p.type === "elephant" || p.type === "advisor") {
    return `${name}${fromFile}${verb}${toFile}`;
  }
  const steps = Math.abs(tr - fr);
  return `${name}${fromFile}${verb}${side === "red" ? cnNum[steps] : String(steps)}`;
}
