import "./style.css";
import type { Json } from "@nexttodo/plugin";
import { chooseMove, type Difficulty } from "./ai";
import { play, setSound } from "./audio";
import {
  PIECE_LABEL,
  applyMove,
  findKing,
  gameStatus,
  initialBoard,
  isInCheck,
  legalMoves,
  moveNotation,
  other,
  type Board,
  type Move,
  type Piece,
  type PieceType,
  type Side,
} from "./xiangqi";

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
const zh = () => nt.context.language === "zh";

type Mode = "ai" | "pvp";
interface Record0 {
  from: number;
  to: number;
  notation: string;
  side: Side;
  captured: { type: PieceType; side: Side } | null;
}
interface Save {
  board: Board;
  turn: Side;
  mode: Mode;
  difficulty: Difficulty;
  human: Side;
  sound: boolean;
  history: Record0[];
}
interface Stats {
  red: number;
  black: number;
  draw: number;
}

const KEY = "xiangqi-game";
const STATS = "xiangqi-stats";

const state: {
  board: Board;
  turn: Side;
  mode: Mode;
  difficulty: Difficulty;
  human: Side;
  sound: boolean;
  history: Record0[];
  stats: Stats;
  selected: number | null;
  targets: Move[];
  lastMove: { from: number; to: number } | null;
  hint: { from: number; to: number } | null;
  thinking: boolean;
  over: boolean;
  winner: Side | null;
  reason: "checkmate" | "stalemate" | "draw" | "resign" | null;
  checkedKing: number;
  timer: number;
  timer2: number;
} = {
  board: initialBoard(),
  turn: "red",
  mode: "ai",
  difficulty: "medium",
  human: "red",
  sound: true,
  history: [],
  stats: { red: 0, black: 0, draw: 0 },
  selected: null,
  targets: [],
  lastMove: null,
  hint: null,
  thinking: false,
  over: false,
  winner: null,
  reason: null,
  checkedKing: -1,
  timer: 0,
  timer2: 0,
};

/* ---------- 文案 ---------- */
const T = {
  title: () => (zh() ? "中国象棋" : "Chinese Chess"),
  subtitle: () => (zh() ? "运筹帷幄，决胜千里" : "Strategy wins a thousand miles"),
  redWin: () => (zh() ? "红方" : "Red"),
  blackWin: () => (zh() ? "黑方" : "Black"),
  draw: () => (zh() ? "和棋" : "Draw"),
  redTurn: () => (zh() ? "红方走棋" : "Red to move"),
  blackTurn: () => (zh() ? "黑方走棋" : "Black to move"),
  thinking: () => (zh() ? "正在思考…" : "Thinking…"),
  check: () => (zh() ? "将军！" : "Check!"),
  win: (s: Side) => (zh() ? `${s === "red" ? "红" : "黑"}方胜！` : `${s === "red" ? "Red" : "Black"} wins!`),
  resignWin: (s: Side) => (zh() ? `${s === "red" ? "红" : "黑"}方认输` : `${s === "red" ? "Red" : "Black"} resigned`),
  stalemate: () => (zh() ? "困毙，红方胜" : "Stalemate — Red wins"),
  restart: () => (zh() ? "再来一局" : "New game"),
  undo: () => (zh() ? "悔棋" : "Undo"),
  hint: () => (zh() ? "提示" : "Hint"),
  resign: () => (zh() ? "认输" : "Resign"),
  mode: () => (zh() ? "对战" : "Mode"),
  ai: () => (zh() ? "人机" : "vs AI"),
  pvp: () => (zh() ? "双人" : "2 players"),
  difficulty: () => (zh() ? "难度" : "Level"),
  easy: () => (zh() ? "简单" : "Easy"),
  medium: () => (zh() ? "中等" : "Medium"),
  hard: () => (zh() ? "困难" : "Hard"),
  side: () => (zh() ? "我执" : "I play"),
  sound: () => (zh() ? "音效" : "Sound"),
  moves: () => (zh() ? "棋谱" : "Moves"),
  rounds: () => (zh() ? "回合" : "Round"),
  confirmResign: () => (zh() ? "确定认输本局吗？" : "Resign this game?"),
  hintToast: (n: string) => (zh() ? `建议走：${n}` : `Try: ${n}`),
  wins: () => (zh() ? "战绩" : "Record"),
};

/* ---------- 棋盘调色板 ----------
   棋盘与棋子是游戏内容，需要固定的木色/红黑色，不能写死在 CSS（strict 规范禁止），
   因此在运行时注入自定义属性。深浅色各一套，保证可读与质感。 */
function applyPalette(): void {
  const dark = nt.context.theme.dark;
  const p: Record<string, string> = {
    "--xq-wood-1": dark ? "#c9a877" : "#f0d6a8",
    "--xq-wood-2": dark ? "#b98f57" : "#e3bd82",
    "--xq-wood-3": dark ? "#a97c45" : "#d3a566",
    "--xq-gloss": dark ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.20)",
    "--xq-grain": dark ? "rgba(58,38,20,.06)" : "rgba(107,74,43,.05)",
    "--xq-frame": dark ? "#5c3519" : "#7b4a24",
    "--xq-rim": dark ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.28)",
    "--xq-line": dark ? "#3a2614" : "#6b4a2b",
    "--xq-shadow-strong": dark ? "rgba(0,0,0,.45)" : "rgba(80,45,15,.35)",
    "--xq-shadow-mid": dark ? "rgba(0,0,0,.35)" : "rgba(120,80,35,.28)",
    "--xq-red": dark ? "#e0484d" : "#c1272d",
    "--xq-black": dark ? "#d8d3c8" : "#2b2b2b",
    "--xq-piece-hi": "#fffdf6",
    "--xq-piece-cream": dark ? "#efe0bd" : "#f6e7c8",
    "--xq-piece-lo": dark ? "#c9ad7c" : "#d9bf8f",
    "--xq-piece-edge": "rgba(90,60,30,.5)",
    "--xq-piece-side": "rgba(120,80,35,.55)",
    "--xq-piece-rim": "rgba(255,255,255,.45)",
    "--xq-mark": "rgba(60,50,40,.45)",
    "--xq-mark-soft": "rgba(60,50,40,.35)",
    "--xq-capture-glow": "rgba(193,39,45,.55)",
  };
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(p)) root.setProperty(k, v);
}

/* ---------- 棋盘几何 ---------- */
const CELL = 100;
const MX = 50;
const MY = 50;
const VW = 900;
const VH = 1000;
const px = (_r: number, c: number) => MX + c * CELL;
const py = (r: number, _c: number) => MY + r * CELL;
const leftPct = (i: number) => (px(Math.floor(i / 9), i % 9) / VW) * 100;
const topPct = (i: number) => (py(Math.floor(i / 9), i % 9) / VH) * 100;

function buildGrid(): void {
  const L: string[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number, w = 2, cls = "ln") =>
    `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}"/>`;

  // 横线（10 条）
  for (let r = 0; r < 10; r++) L.push(line(MX, MY + r * CELL, MX + 8 * CELL, MY + r * CELL));
  // 竖线：边线贯通，中间线在楚河汉界处断开
  for (let c = 0; c < 9; c++) {
    const x = MX + c * CELL;
    if (c === 0 || c === 8) L.push(line(x, MY, x, MY + 9 * CELL));
    else {
      L.push(line(x, MY, x, MY + 4 * CELL));
      L.push(line(x, MY + 5 * CELL, x, MY + 9 * CELL));
    }
  }
  // 九宫斜线
  for (const [ox, oy] of [[3, 0], [3, 7]] as const) {
    L.push(line(MX + ox * CELL, MY + oy * CELL, MX + (ox + 2) * CELL, MY + (oy + 2) * CELL));
    L.push(line(MX + (ox + 2) * CELL, MY + oy * CELL, MX + ox * CELL, MY + (oy + 2) * CELL));
  }
  // 炮位、兵位标记（小折角）
  const star = (r: number, c: number) => {
    const x = px(r, c);
    const y = py(r, c);
    const d = 6;
    const arm = 13;
    const corners: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [sx, sy] of corners) {
      const cx = x + sx * d;
      const cy = y + sy * d;
      if (cx <= MX || cx >= MX + 8 * CELL) continue;
      L.push(line(cx, cy, cx + sx * arm, cy, 2, "tick"));
      L.push(line(cx, cy, cx, cy + sy * arm, 2, "tick"));
    }
  };
  for (const c of [1, 7]) { star(2, c); star(7, c); }
  for (const c of [0, 2, 4, 6, 8]) { star(3, c); star(6, c); }

  const grid = $("#grid");
  grid.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
  grid.innerHTML = `
    <g stroke="var(--xq-line)" stroke-linecap="square">${L.join("")}</g>
    <g fill="var(--xq-line)" font-family="STKaiti, KaiTi, serif" font-weight="700" opacity="0.75">
      <text x="${VW / 2 - 120}" y="${MY + 4.5 * CELL + 12}" font-size="58" text-anchor="middle">楚 河</text>
      <text x="${VW / 2 + 120}" y="${MY + 4.5 * CELL + 12}" font-size="58" text-anchor="middle">汉 界</text>
    </g>`;
}

/* ---------- 渲染 ---------- */
function pieceEl(piece: Piece, i: number, cls: string): HTMLElement {
  const el = document.createElement("div");
  el.className = `piece ${piece.side} ${cls}`.trim();
  el.style.left = `${leftPct(i)}%`;
  el.style.top = `${topPct(i)}%`;
  el.dataset.idx = String(i);
  const glyph = document.createElement("span");
  glyph.className = "glyph";
  glyph.textContent = PIECE_LABEL[piece.type][piece.side];
  el.appendChild(glyph);
  el.addEventListener("click", () => onPiece(i));
  return el;
}

function render(): void {
  // 文案
  $("#title").textContent = T.title();
  $("#subtitle").textContent = T.subtitle();
  setSeg($("#mode"), T.ai(), T.pvp());
  setSeg($("#difficulty"), T.easy(), T.medium(), T.hard());
  setSeg($("#human"), T.redWin(), T.blackWin());
  $("#new").textContent = T.restart();
  $("#undo").textContent = T.undo();
  $("#hint").textContent = T.hint();
  $("#resign").textContent = T.resign();
  $("#sound-label").textContent = T.sound();
  $("#moves-head").textContent = `${T.moves()} · ${T.wins()} ${state.stats.red}:${state.stats.black}:${state.stats.draw}`;

  // 分段控件当前值
  ($("#mode") as Seg).value = state.mode;
  ($("#difficulty") as Seg).value = state.difficulty;
  ($("#human") as Seg).value = state.human;
  ($("#sound") as SwitchEl).checked = state.sound;

  renderStatus();
  renderBoard();
  renderCaptured();
  renderMoves();
}

function renderStatus(): void {
  const bar = $("#status");
  bar.replaceChildren();
  const dot = document.createElement("span");
  dot.className = `turn-dot ${state.over ? (state.winner ?? state.turn) : state.turn}`;
  bar.appendChild(dot);
  const label = document.createElement("span");
  if (state.over) {
    if (state.reason === "resign") { label.className = "over-red"; label.textContent = T.resignWin(state.winner!); }
    else if (state.reason === "draw") { label.textContent = T.draw(); }
    else if (state.winner) { label.className = state.winner === "red" ? "over-red" : "over-black"; label.textContent = T.win(state.winner); }
    else if (state.reason === "stalemate") { label.textContent = T.stalemate(); }
  } else if (state.thinking) {
    label.className = "think";
    label.textContent = T.thinking();
  } else {
    label.textContent = state.turn === "red" ? T.redTurn() : T.blackTurn();
    if (state.checkedKing >= 0) { label.className = "check"; label.textContent += ` · ${T.check()}`; }
  }
  bar.appendChild(label);

  const score = $("#score");
  score.replaceChildren();
  const mk = (n: number, col: string) => {
    const c = document.createElement("div");
    c.className = "chip";
    const b = document.createElement("b");
    b.textContent = String(n);
    c.appendChild(b);
    c.append(document.createTextNode(` ${col}`));
    return c;
  };
  score.append(mk(state.stats.red, T.redWin()), mk(state.stats.black, T.blackWin()), mk(state.stats.draw, T.draw()));
}

function renderBoard(): void {
  const layer = $("#layer");
  layer.replaceChildren();

  // 上一步位置标记
  if (state.lastMove) {
    const a = document.createElement("div");
    a.className = "mark";
    a.style.left = `${leftPct(state.lastMove.from)}%`;
    a.style.top = `${topPct(state.lastMove.from)}%`;
    const b = document.createElement("div");
    b.className = "mark to";
    b.style.left = `${leftPct(state.lastMove.to)}%`;
    b.style.top = `${topPct(state.lastMove.to)}%`;
    layer.append(a, b);
  }

  // 棋子
  let movedEl: HTMLElement | null = null;
  for (let i = 0; i < 90; i++) {
    const p = state.board[i];
    if (!p) continue;
    let cls = "";
    if (i === state.selected) cls = "selected";
    else if (i === state.checkedKing) cls = "checked";
    if (state.hint && state.hint.from === i) cls = "hint-from";
    if (state.hint && state.hint.to === i) cls = "hint-to";
    const el = pieceEl(p, i, cls);
    if (state.lastMove && i === state.lastMove.to) movedEl = el;
    layer.appendChild(el);
  }

  // 可落点
  for (const m of state.targets) {
    const t = document.createElement("div");
    t.className = `target${m.captured ? " capture" : ""}`;
    t.style.left = `${leftPct(m.to)}%`;
    t.style.top = `${topPct(m.to)}%`;
    t.addEventListener("click", () => void playMove(m));
    layer.appendChild(t);
  }

  // 落子轻微动画
  if (movedEl && "animate" in movedEl) {
    movedEl.animate(
      [{ filter: "brightness(1.35)" }, { filter: "brightness(1)" }],
      { duration: 380, easing: "ease-out" },
    );
  }
}

function renderCaptured(): void {
  const box = $("#captured");
  box.replaceChildren();
  const group = (eater: Side) => {
    const taken = state.history.filter((h) => h.side === eater && h.captured).map((h) => h.captured!);
    if (!taken.length) return null;
    const g = document.createElement("div");
    g.className = "cap-group";
    const lbl = document.createElement("span");
    lbl.className = "cap-label";
    lbl.textContent = eater === "red" ? T.redWin() : T.blackWin();
    g.appendChild(lbl);
    for (const c of taken) {
      const s = document.createElement("span");
      s.className = `cap ${c.side}`;
      s.textContent = PIECE_LABEL[c.type][c.side];
      g.appendChild(s);
    }
    return g;
  };
  const a = group("red");
  const b = group("black");
  if (a) box.appendChild(a);
  if (b) box.appendChild(b);
}

function renderMoves(): void {
  const box = $("#moves");
  box.replaceChildren();
  const rounds = Math.ceil(state.history.length / 2);
  if (!rounds) {
    const e = document.createElement("div");
    e.className = "mv-empty";
    e.style.gridColumn = "1 / -1";
    e.style.textAlign = "center";
    e.textContent = zh() ? "对局开始，红方先行" : "Game start — Red moves first";
    box.appendChild(e);
    return;
  }
  for (let i = 0; i < rounds; i++) {
    const row = document.createElement("div");
    row.className = "mv-row";
    const no = document.createElement("span");
    no.className = "mv-no";
    no.textContent = String(i + 1);
    const r = document.createElement("span");
    r.className = `mv-red${state.history[i * 2] ? "" : " mv-empty"}`;
    r.textContent = state.history[i * 2]?.notation ?? "··";
    const b = document.createElement("span");
    b.className = `mv-black${state.history[i * 2 + 1] ? "" : " mv-empty"}`;
    b.textContent = state.history[i * 2 + 1]?.notation ?? "··";
    row.append(no, r, b);
    box.appendChild(row);
  }
  box.scrollTop = box.scrollHeight;
}

/* ---------- 交互 ---------- */
function canAct(): boolean {
  if (state.over || state.thinking) return false;
  if (state.mode === "ai" && state.turn !== state.human) return false;
  return true;
}

function onPiece(i: number): void {
  if (!canAct()) return;
  const p = state.board[i];
  if (!p || p.side !== state.turn) return;
  if (state.selected === i) {
    state.selected = null;
    state.targets = [];
  } else {
    state.selected = i;
    state.targets = legalMoves(state.board, state.turn).filter((m) => m.from === i);
    play("select");
  }
  state.hint = null;
  render();
}

async function playMove(m: Move, fromAI = false): Promise<void> {
  // AI 落子由 maybeAI 驱动，不受"必须人类回合"限制；但仍需排除对局结束/正在思考。
  if (state.over || state.thinking) return;
  if (!fromAI && state.mode === "ai" && state.turn !== state.human) return;
  const notation = moveNotation(state.board, m);
  const cap = m.captured ? { type: m.captured.type, side: m.captured.side } : null;
  state.history.push({ from: m.from, to: m.to, notation, side: state.turn, captured: cap });
  state.board = applyMove(state.board, m);
  state.lastMove = { from: m.from, to: m.to };
  state.selected = null;
  state.targets = [];
  state.hint = null;

  const next = other(state.turn);
  const status = gameStatus(state.board, next);
  state.checkedKing = isInCheck(state.board, next) ? findKing(state.board, next) : -1;
  play(cap ? "capture" : "move");

  if (status.over) {
    state.over = true;
    state.winner = status.winner;
    state.reason = status.reason === "draw" ? "draw" : status.reason ?? null;
    if (state.checkedKing >= 0) play("check");
    state.stats[state.winner ?? "draw"]++;
    play(state.winner === state.human || state.mode === "pvp" ? "win" : "lose");
    render();
    void save();
    void saveStats();
    return;
  }

  if (state.checkedKing >= 0) play("check");
  state.turn = next;
  render();
  void save();
  maybeAI();
}

function maybeAI(): void {
  if (state.mode !== "ai" || state.over || state.turn === state.human) return;
  state.thinking = true;
  render();
  clearTimeout(state.timer);
  state.timer = window.setTimeout(() => {
    let mv: Move | null = null;
    try {
      mv = chooseMove(state.board, state.turn, state.difficulty);
    } catch {
      // 任何异常都退回一个合法着法，绝不让对局停在"正在思考"。
      mv = legalMoves(state.board, state.turn)[0] ?? null;
    } finally {
      state.thinking = false;
    }
    if (!mv) {
      state.over = true;
      state.winner = other(state.turn);
      state.reason = "stalemate";
      void save();
      render();
      return;
    }
    // 关键：AI 落子必须绕过"仅人类回合可操作"的检查，否则会卡死。
    void playMove(mv, true);
  }, 180);
}

function rebuild(records: Record0[]): Board {
  let b = initialBoard();
  for (const rec of records) {
    const p = b[rec.from];
    if (!p) continue;
    b = applyMove(b, { from: rec.from, to: rec.to, piece: p.type, captured: null });
  }
  return b;
}

function undo(): void {
  if (!state.history.length || state.thinking) return;
  const steps = state.mode === "ai" ? 2 : 1;
  for (let i = 0; i < steps && state.history.length; i++) state.history.pop();
  state.board = rebuild(state.history);
  state.turn = state.history.length % 2 === 0 ? "red" : "black";
  state.over = false;
  state.winner = null;
  state.reason = null;
  state.selected = null;
  state.targets = [];
  state.hint = null;
  state.lastMove = state.history.length
    ? { from: state.history[state.history.length - 1].from, to: state.history[state.history.length - 1].to }
    : null;
  state.checkedKing = -1;
  clearTimeout(state.timer);
  void save();
  render();
}

function hint(): void {
  if (!canAct()) return;
  const mv = chooseMove(state.board, state.turn, "hard");
  if (!mv) return;
  state.hint = { from: mv.from, to: mv.to };
  render();
  void nt.ui.toast(T.hintToast(moveNotation(state.board, mv)));
  clearTimeout(state.timer2);
  state.timer2 = window.setTimeout(() => { state.hint = null; render(); }, 3500);
}

async function resign(): Promise<void> {
  if (state.over || state.thinking) return;
  const ok = await nt.ui.confirm(T.confirmResign());
  if (!ok) return;
  const loser = state.mode === "ai" ? state.human : state.turn;
  state.winner = other(loser);
  state.over = true;
  state.reason = "resign";
  state.stats[state.winner]++;
  clearTimeout(state.timer);
  play("lose");
  await save();
  await saveStats();
  render();
}

function newGame(): void {
  state.board = initialBoard();
  state.turn = "red";
  state.history = [];
  state.selected = null;
  state.targets = [];
  state.lastMove = null;
  state.hint = null;
  state.over = false;
  state.winner = null;
  state.reason = null;
  state.checkedKing = -1;
  clearTimeout(state.timer);
  void save();
  render();
  maybeAI();
}

/* ---------- 存取 ---------- */
async function save(): Promise<void> {
  const data: Save = {
    board: state.board,
    turn: state.turn,
    mode: state.mode,
    difficulty: state.difficulty,
    human: state.human,
    sound: state.sound,
    history: state.history,
  };
  try { await nt.storage.set(KEY, data as unknown as NonNullable<Json>); } catch { /* 存储失败不影响对局 */ }
}
async function saveStats(): Promise<void> {
  try { await nt.storage.set(STATS, state.stats as unknown as NonNullable<Json>); } catch { /* ignore */ }
}
async function load(): Promise<void> {
  try {
    const s = (await nt.storage.get(KEY)) as Save | undefined;
    if (s && Array.isArray(s.board) && s.board.length === 90) {
      state.board = s.board;
      state.turn = s.turn === "black" ? "black" : "red";
      state.mode = s.mode === "pvp" ? "pvp" : "ai";
      state.difficulty = s.difficulty ?? "medium";
      state.human = s.human === "black" ? "black" : "red";
      state.sound = s.sound !== false;
      state.history = Array.isArray(s.history) ? s.history : [];
      state.lastMove = state.history.length
        ? { from: state.history[state.history.length - 1].from, to: state.history[state.history.length - 1].to }
        : null;
    }
    const st = (await nt.storage.get(STATS)) as Stats | undefined;
    if (st && typeof st.red === "number") state.stats = st;
  } catch { /* 用默认新局 */ }
  setSound(state.sound);
}

/* ---------- 控件 ---------- */
type Seg = HTMLElement & { value: string };
type SwitchEl = HTMLElement & { checked: boolean };
function setSeg(el: HTMLElement, ...labels: string[]): void {
  const opts = el.querySelectorAll("option");
  opts.forEach((o, i) => { if (labels[i] !== undefined) o.textContent = labels[i]; });
}

function bind(): void {
  $("#new").addEventListener("click", () => void confirmNew());
  $("#undo").addEventListener("click", undo);
  $("#hint").addEventListener("click", hint);
  $("#resign").addEventListener("click", () => void resign());

  ($("#mode") as Seg).addEventListener("change", (e) => {
    state.mode = (e.target as Seg).value as Mode;
    newGame();
  });
  ($("#difficulty") as Seg).addEventListener("change", (e) => {
    state.difficulty = (e.target as Seg).value as Difficulty;
    void save();
  });
  ($("#human") as Seg).addEventListener("change", (e) => {
    state.human = (e.target as Seg).value as Side;
    newGame();
  });
  ($("#sound") as SwitchEl).addEventListener("change", (e) => {
    state.sound = (e.target as SwitchEl).checked;
    setSound(state.sound);
    if (state.sound) play("select");
    void save();
  });
}

/** 有对局进行中时，新开一局前确认。 */
async function confirmNew(): Promise<void> {
  if (!state.over && state.history.length > 0) {
    const ok = await nt.ui.confirm(zh() ? "放弃当前对局，重新开始？" : "Discard current game and restart?");
    if (!ok) return;
  }
  newGame();
}

/* ---------- 启动 ---------- */
applyPalette();
buildGrid();
bind();
nt.on("context", () => { applyPalette(); render(); });
void load().then(() => {
  render();
  maybeAI();
});
