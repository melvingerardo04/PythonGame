// Playable Tetris adapted from pickgames/tetris/index.py & difficulties.py

import { arcadeStore, sound } from './storage.js';

const COLS = 10;
const ROWS = 20;
const CELL = 30;

const PIECES = [
    null,
    { color: '#06b6d4', shape: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] }, // I
    { color: '#ef4444', shape: [[2,2,0],[0,2,2],[0,0,0]] },                 // Z
    { color: '#22c55e', shape: [[0,3,3],[3,3,0],[0,0,0]] },                 // S
    { color: '#3b82f6', shape: [[4,0,0],[4,4,4],[0,0,0]] },                 // J
    { color: '#f97316', shape: [[0,0,5],[5,5,5],[0,0,0]] },                 // L
    { color: '#a855f7', shape: [[0,6,0],[6,6,6],[0,0,0]] },                 // T
    { color: '#eab308', shape: [[7,7],[7,7]] }                              // O
];

const DIFF_START_LEVEL = { easy: 1, medium: 3, hard: 5 };
const LINE_POINTS = [0, 100, 300, 500, 800];

function cloneMatrix(m) {
    return m.map((row) => [...row]);
}

function rotateCW(matrix) {
    const n = matrix.length;
    const out = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            out[c][n - 1 - r] = matrix[r][c];
        }
    }
    return out;
}

export class TetrisGame {
    constructor({ onScoreUpdate }) {
        this.onScoreUpdate = onScoreUpdate;
        this.canvas = document.getElementById('tetris-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.nextCtx = document.getElementById('tetris-next-canvas').getContext('2d');
        this.holdCtx = document.getElementById('tetris-hold-canvas').getContext('2d');

        this.overlay = document.getElementById('tetris-overlay');
        this.overlayTitle = document.getElementById('tetris-overlay-title');
        this.overlaySub = document.getElementById('tetris-overlay-sub');
        this.startBtn = document.getElementById('btn-tetris-start');
        this.pauseBtn = document.getElementById('btn-tetris-pause');
        this.scoreEl = document.getElementById('tetris-score');
        this.linesEl = document.getElementById('tetris-lines');
        this.levelEl = document.getElementById('tetris-level');

        this.difficulty = 'easy';
        this.state = 'idle'; // idle | running | paused | gameover
        this.rafId = null;
        this.lastTime = 0;
        this.dropAccumulator = 0;

        this.resetBoard();
        this.bindUI();
        this.draw();
    }

    bindUI() {
        this.startBtn.addEventListener('click', () => {
            sound.playClick();
            if (this.state === 'paused') {
                this.resume();
            } else {
                this.start();
            }
        });

        this.pauseBtn.addEventListener('click', () => {
            sound.playClick();
            this.togglePause();
        });

        document.getElementById('btn-tetris-restart').addEventListener('click', () => {
            sound.playClick();
            this.start();
        });

        document.querySelectorAll('[data-tetris-diff]').forEach((btn) => {
            btn.addEventListener('click', () => {
                sound.playClick();
                this.difficulty = btn.getAttribute('data-tetris-diff');
                document.querySelectorAll('[data-tetris-diff]').forEach((b) =>
                    b.classList.toggle('active', b === btn)
                );
                if (this.state === 'idle' || this.state === 'gameover') {
                    this.level = DIFF_START_LEVEL[this.difficulty];
                    this.updateHUD();
                } else {
                    this.start();
                }
            });
        });

        document.querySelectorAll('[data-tetris-act]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-tetris-act');
                if (this.state !== 'running') return;
                if (act === 'left') this.move(-1);
                else if (act === 'right') this.move(1);
                else if (act === 'down') this.softDrop();
                else if (act === 'rotate') this.rotate();
                else if (act === 'drop') this.hardDrop();
                else if (act === 'hold') this.holdPiece();
            });
        });
    }

    resetBoard() {
        this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
        this.bag = [];
        this.score = 0;
        this.lines = 0;
        this.level = DIFF_START_LEVEL[this.difficulty];
        this.holdType = null;
        this.holdUsed = false;
        this.current = this.createPiece(this.nextFromBag());
        this.nextType = this.nextFromBag();
        this.dropAccumulator = 0;
        this.updateHUD();
    }

    nextFromBag() {
        if (this.bag.length === 0) {
            this.bag = [1, 2, 3, 4, 5, 6, 7];
            for (let i = this.bag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
            }
        }
        return this.bag.pop();
    }

    createPiece(type) {
        const shape = cloneMatrix(PIECES[type].shape);
        return {
            type,
            shape,
            x: Math.floor((COLS - shape[0].length) / 2),
            y: 0
        };
    }

    dropIntervalMs() {
        return Math.max(95, 820 - (this.level - 1) * 78);
    }

    start() {
        this.resetBoard();
        this.state = 'running';
        this.overlay.classList.add('hidden');
        this.pauseBtn.textContent = 'Pause';
        sound.startTetrisBgm();
        this.lastTime = performance.now();
        this.loop(this.lastTime);
    }

    pause() {
        if (this.state !== 'running') return;
        this.state = 'paused';
        cancelAnimationFrame(this.rafId);
        sound.stopBgm();
        this.pauseBtn.textContent = 'Resume';
        this.showOverlay('Paused', 'Take a breather and resume whenever ready.', 'Resume');
    }

    resume() {
        if (this.state !== 'paused') return;
        this.state = 'running';
        this.overlay.classList.add('hidden');
        this.pauseBtn.textContent = 'Pause';
        sound.startTetrisBgm();
        this.lastTime = performance.now();
        this.loop(this.lastTime);
    }

    togglePause() {
        if (this.state === 'running') this.pause();
        else if (this.state === 'paused') this.resume();
    }

    showOverlay(title, sub, btnText) {
        this.overlayTitle.textContent = title;
        this.overlaySub.textContent = sub;
        this.startBtn.textContent = btnText;
        this.overlay.classList.remove('hidden');
    }

    collides(shape, offsetX, offsetY) {
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                const nx = offsetX + c;
                const ny = offsetY + r;
                if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
                if (ny >= 0 && this.board[ny][nx]) return true;
            }
        }
        return false;
    }

    move(dx) {
        if (!this.collides(this.current.shape, this.current.x + dx, this.current.y)) {
            this.current.x += dx;
            this.draw();
        }
    }

    rotate() {
        const rotated = rotateCW(this.current.shape);
        const kicks = [0, -1, 1, -2, 2];
        for (const k of kicks) {
            if (!this.collides(rotated, this.current.x + k, this.current.y)) {
                this.current.shape = rotated;
                this.current.x += k;
                this.draw();
                return;
            }
        }
    }

    softDrop() {
        if (!this.collides(this.current.shape, this.current.x, this.current.y + 1)) {
            this.current.y += 1;
            this.score += 1;
            this.dropAccumulator = 0;
            this.updateHUD();
            this.draw();
        } else {
            this.lockPiece();
        }
    }

    hardDrop() {
        let dropped = 0;
        while (!this.collides(this.current.shape, this.current.x, this.current.y + 1)) {
            this.current.y += 1;
            dropped += 1;
        }
        this.score += dropped * 2;
        this.lockPiece();
    }

    holdPiece() {
        if (this.holdUsed) return;
        const curType = this.current.type;
        if (this.holdType === null) {
            this.holdType = curType;
            this.current = this.createPiece(this.nextType);
            this.nextType = this.nextFromBag();
        } else {
            const swapType = this.holdType;
            this.holdType = curType;
            this.current = this.createPiece(swapType);
        }
        this.holdUsed = true;
        this.draw();
    }

    lockPiece() {
        const { shape, x, y, type } = this.current;
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c] && y + r >= 0) {
                    this.board[y + r][x + c] = type;
                }
            }
        }

        // Clear full lines
        let cleared = 0;
        for (let r = ROWS - 1; r >= 0; r--) {
            if (this.board[r].every((cell) => cell !== 0)) {
                this.board.splice(r, 1);
                this.board.unshift(Array(COLS).fill(0));
                cleared += 1;
                r += 1;
            }
        }

        if (cleared > 0) {
            this.lines += cleared;
            this.score += (LINE_POINTS[cleared] || 800) * this.level;
            this.level = DIFF_START_LEVEL[this.difficulty] + Math.floor(this.lines / 10);
            sound.playClick();
        }

        this.holdUsed = false;
        this.current = this.createPiece(this.nextType);
        this.nextType = this.nextFromBag();
        this.dropAccumulator = 0;
        this.updateHUD();

        if (this.collides(this.current.shape, this.current.x, this.current.y)) {
            this.state = 'gameover';
            cancelAnimationFrame(this.rafId);
            sound.stopBgm();
            const isRecord = arcadeStore.recordTetris(this.score);
            this.onScoreUpdate();
            this.showOverlay(
                isRecord ? 'New High Score!' : 'Game Over',
                `Final Score: ${this.score.toLocaleString()} (${this.lines} lines cleared)`,
                'Play Again'
            );
        } else if (this.score > arcadeStore.data.tetrisHigh.score) {
            arcadeStore.recordTetris(this.score);
            this.onScoreUpdate();
        }

        this.draw();
    }

    updateHUD() {
        this.scoreEl.textContent = this.score.toLocaleString();
        this.linesEl.textContent = String(this.lines);
        this.levelEl.textContent = String(this.level);
    }

    handleKey(e) {
        if (this.state === 'idle' || this.state === 'gameover') {
            if (e.code === 'Enter' || e.code === 'Space') {
                e.preventDefault();
                this.start();
            }
            return;
        }
        if (e.key === 'p' || e.key === 'P') {
            e.preventDefault();
            this.togglePause();
            return;
        }
        if (this.state !== 'running') return;

        if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code)) {
            e.preventDefault();
        }
        if (e.code === 'ArrowLeft') this.move(-1);
        else if (e.code === 'ArrowRight') this.move(1);
        else if (e.code === 'ArrowDown') this.softDrop();
        else if (e.code === 'ArrowUp' || e.key === 'x' || e.key === 'X') this.rotate();
        else if (e.code === 'Space') this.hardDrop();
        else if (e.key === 'c' || e.key === 'C' || e.key === 'Shift') this.holdPiece();
    }

    loop(now) {
        if (this.state !== 'running') return;
        const delta = now - this.lastTime;
        this.lastTime = now;
        this.dropAccumulator += delta;

        if (this.dropAccumulator >= this.dropIntervalMs()) {
            this.dropAccumulator = 0;
            if (!this.collides(this.current.shape, this.current.x, this.current.y + 1)) {
                this.current.y += 1;
            } else {
                this.lockPiece();
            }
        }

        this.draw();
        this.rafId = requestAnimationFrame((t) => this.loop(t));
    }

    drawCell(ctx, x, y, size, color, alpha = 1) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
        // Subtle top bevel highlight
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + 2, y + 2, size - 4, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + 2, y + size - 5, size - 4, 3);
        ctx.restore();
    }

    drawPreview(ctx, type) {
        ctx.fillStyle = '#111824';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        if (!type) return;
        const { shape, color } = PIECES[type];
        const size = 22;
        // Bounding box of active cells to center neatly
        let minR = 4, maxR = -1, minC = 4, maxC = -1;
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    minR = Math.min(minR, r);
                    maxR = Math.max(maxR, r);
                    minC = Math.min(minC, c);
                    maxC = Math.max(maxC, c);
                }
            }
        }
        const pieceW = (maxC - minC + 1) * size;
        const pieceH = (maxR - minR + 1) * size;
        const ox = Math.floor((ctx.canvas.width - pieceW) / 2) - minC * size;
        const oy = Math.floor((ctx.canvas.height - pieceH) / 2) - minR * size;

        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    this.drawCell(ctx, ox + c * size, oy + r * size, size, color);
                }
            }
        }
    }

    draw() {
        const ctx = this.ctx;
        ctx.fillStyle = '#111824';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Subtle board grid
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        for (let c = 1; c < COLS; c++) {
            ctx.beginPath();
            ctx.moveTo(c * CELL, 0);
            ctx.lineTo(c * CELL, ROWS * CELL);
            ctx.stroke();
        }
        for (let r = 1; r < ROWS; r++) {
            ctx.beginPath();
            ctx.moveTo(0, r * CELL);
            ctx.lineTo(COLS * CELL, r * CELL);
            ctx.stroke();
        }

        // Placed blocks
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cell = this.board[r][c];
                if (cell) {
                    this.drawCell(ctx, c * CELL, r * CELL, CELL, PIECES[cell].color);
                }
            }
        }

        // Ghost piece
        if (this.current) {
            let ghostY = this.current.y;
            while (!this.collides(this.current.shape, this.current.x, ghostY + 1)) {
                ghostY += 1;
            }
            const color = PIECES[this.current.type].color;
            for (let r = 0; r < this.current.shape.length; r++) {
                for (let c = 0; c < this.current.shape[r].length; c++) {
                    if (this.current.shape[r][c]) {
                        this.drawCell(ctx, (this.current.x + c) * CELL, (ghostY + r) * CELL, CELL, color, 0.22);
                    }
                }
            }
            // Active piece
            for (let r = 0; r < this.current.shape.length; r++) {
                for (let c = 0; c < this.current.shape[r].length; c++) {
                    if (this.current.shape[r][c]) {
                        this.drawCell(ctx, (this.current.x + c) * CELL, (this.current.y + r) * CELL, CELL, color, 1);
                    }
                }
            }
        }

        this.drawPreview(this.nextCtx, this.nextType);
        this.drawPreview(this.holdCtx, this.holdType);
    }
}
