// Playable Snake adapted from pickgames/snakes/index.py

import { arcadeStore, sound } from './storage.js';

const GRID = 24;
const CELL = 20; // 24 * 20 = 480px matching Pygame 480x480 arena
const SPEEDS = { slow: 145, normal: 100, fast: 68 };

export class SnakeGame {
    constructor({ onScoreUpdate }) {
        this.onScoreUpdate = onScoreUpdate;
        this.canvas = document.getElementById('snake-canvas');
        this.ctx = this.canvas.getContext('2d');

        this.overlay = document.getElementById('snake-overlay');
        this.overlayTitle = document.getElementById('snake-overlay-title');
        this.overlaySub = document.getElementById('snake-overlay-sub');
        this.startBtn = document.getElementById('btn-snake-start');
        this.pauseBtn = document.getElementById('btn-snake-pause');

        this.scoreEl = document.getElementById('snake-score');
        this.lengthEl = document.getElementById('snake-length');
        this.bestEl = document.getElementById('snake-best');

        this.wallMode = 'wrap'; // wrap (matching Pygame default) | solid
        this.speedMode = 'normal';
        this.state = 'idle'; // idle | running | paused | gameover
        this.timer = null;

        this.resetState();
        this.bindUI();
        this.draw();
    }

    bindUI() {
        this.startBtn.addEventListener('click', () => {
            sound.playClick();
            if (this.state === 'paused') this.resume();
            else this.start();
        });

        this.pauseBtn.addEventListener('click', () => {
            sound.playClick();
            this.togglePause();
        });

        document.getElementById('btn-snake-restart').addEventListener('click', () => {
            sound.playClick();
            this.start();
        });

        document.querySelectorAll('[data-snake-walls]').forEach((btn) => {
            btn.addEventListener('click', () => {
                sound.playClick();
                this.wallMode = btn.getAttribute('data-snake-walls');
                document.querySelectorAll('[data-snake-walls]').forEach((b) =>
                    b.classList.toggle('active', b === btn)
                );
            });
        });

        document.querySelectorAll('[data-snake-speed]').forEach((btn) => {
            btn.addEventListener('click', () => {
                sound.playClick();
                this.speedMode = btn.getAttribute('data-snake-speed');
                document.querySelectorAll('[data-snake-speed]').forEach((b) =>
                    b.classList.toggle('active', b === btn)
                );
                if (this.state === 'running') {
                    clearInterval(this.timer);
                    this.timer = setInterval(() => this.tick(), SPEEDS[this.speedMode]);
                }
            });
        });

        document.querySelectorAll('[data-snake-dir]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (this.state === 'idle') this.start();
                this.queueDirection(btn.getAttribute('data-snake-dir'));
            });
        });
    }

    resetState() {
        this.snake = [
            { x: 12, y: 12 },
            { x: 11, y: 12 },
            { x: 10, y: 12 }
        ];
        this.dir = { x: 1, y: 0 };
        this.inputQueue = [];
        this.score = 0;
        this.food = this.spawnFood();
        this.updateHUD();
    }

    spawnFood() {
        while (true) {
            const x = Math.floor(Math.random() * GRID);
            const y = Math.floor(Math.random() * GRID);
            if (!this.snake.some((seg) => seg.x === x && seg.y === y)) {
                return { x, y };
            }
        }
    }

    start() {
        clearInterval(this.timer);
        this.resetState();
        this.state = 'running';
        this.overlay.classList.add('hidden');
        this.pauseBtn.textContent = 'Pause';
        this.draw();
        this.timer = setInterval(() => this.tick(), SPEEDS[this.speedMode]);
    }

    pause() {
        if (this.state !== 'running') return;
        this.state = 'paused';
        clearInterval(this.timer);
        this.pauseBtn.textContent = 'Resume';
        this.showOverlay('Paused', 'Snake paused. Resume when you are ready.', 'Resume');
    }

    resume() {
        if (this.state !== 'paused') return;
        this.state = 'running';
        this.overlay.classList.add('hidden');
        this.pauseBtn.textContent = 'Pause';
        this.timer = setInterval(() => this.tick(), SPEEDS[this.speedMode]);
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

    queueDirection(dirName) {
        const vectors = {
            up: { x: 0, y: -1 },
            down: { x: 0, y: 1 },
            left: { x: -1, y: 0 },
            right: { x: 1, y: 0 }
        };
        const next = vectors[dirName];
        if (!next) return;
        const ref = this.inputQueue.length ? this.inputQueue[this.inputQueue.length - 1] : this.dir;
        if (ref.x + next.x === 0 && ref.y + next.y === 0) return; // block 180 reversal
        if (ref.x === next.x && ref.y === next.y) return;
        if (this.inputQueue.length < 2) {
            this.inputQueue.push(next);
        }
    }

    tick() {
        if (this.state !== 'running') return;
        if (this.inputQueue.length > 0) {
            this.dir = this.inputQueue.shift();
        }

        let nx = this.snake[0].x + this.dir.x;
        let ny = this.snake[0].y + this.dir.y;

        if (this.wallMode === 'wrap') {
            if (nx < 0) nx = GRID - 1;
            else if (nx >= GRID) nx = 0;
            if (ny < 0) ny = GRID - 1;
            else if (ny >= GRID) ny = 0;
        } else if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
            this.endGame('You hit the arena wall!');
            return;
        }

        const willEat = nx === this.food.x && ny === this.food.y;
        const bodyToCheck = willEat ? this.snake : this.snake.slice(0, -1);
        if (bodyToCheck.some((seg) => seg.x === nx && seg.y === ny)) {
            this.endGame('You collided with your own tail!');
            return;
        }

        this.snake.unshift({ x: nx, y: ny });
        if (willEat) {
            this.score += 1;
            sound.playClick();
            this.food = this.spawnFood();
            if (arcadeStore.recordSnake(this.score)) {
                this.onScoreUpdate();
            }
        } else {
            this.snake.pop();
        }

        this.updateHUD();
        this.draw();
    }

    endGame(reason) {
        this.state = 'gameover';
        clearInterval(this.timer);
        const isRecord = arcadeStore.recordSnake(this.score);
        this.onScoreUpdate();
        this.updateHUD();
        this.draw();
        this.showOverlay(
            isRecord ? 'New Snake Record!' : 'You Lost!',
            `${reason} Score: ${this.score} (Press C to play again)`,
            'Play Again'
        );
    }

    updateHUD() {
        this.scoreEl.textContent = String(this.score);
        this.lengthEl.textContent = String(this.snake.length);
        this.bestEl.textContent = String(Math.max(this.score, arcadeStore.data.snakeHigh.score));
    }

    handleKey(e) {
        if (this.state === 'gameover' && (e.key === 'c' || e.key === 'C' || e.code === 'Space' || e.code === 'Enter')) {
            e.preventDefault();
            this.start();
            return;
        }
        if (this.state === 'idle' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code)) {
            e.preventDefault();
            this.start();
        }
        if (e.key === 'p' || e.key === 'P') {
            e.preventDefault();
            this.togglePause();
            return;
        }
        if (this.state !== 'running') return;

        const map = {
            ArrowUp: 'up', KeyW: 'up',
            ArrowDown: 'down', KeyS: 'down',
            ArrowLeft: 'left', KeyA: 'left',
            ArrowRight: 'right', KeyD: 'right'
        };
        const dir = map[e.code];
        if (dir) {
            e.preventDefault();
            this.queueDirection(dir);
        }
    }

    draw() {
        const ctx = this.ctx;
        // Subtle two-tone board grid
        for (let r = 0; r < GRID; r++) {
            for (let c = 0; c < GRID; c++) {
                ctx.fillStyle = (r + c) % 2 === 0 ? '#162030' : '#131b29';
                ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
            }
        }

        // Apple / Food
        const fx = this.food.x * CELL + CELL / 2;
        const fy = this.food.y * CELL + CELL / 2;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(fx, fy, CELL * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#86efac';
        ctx.fillRect(fx - 1.5, fy - CELL * 0.48, 3, 5);

        // Snake segments
        this.snake.forEach((seg, idx) => {
            const x = seg.x * CELL;
            const y = seg.y * CELL;
            const pad = idx === 0 ? 1 : 2;
            ctx.fillStyle = idx === 0 ? '#22c55e' : '#16a34a';
            ctx.beginPath();
            ctx.roundRect(x + pad, y + pad, CELL - pad * 2, CELL - pad * 2, idx === 0 ? 6 : 4);
            ctx.fill();

            if (idx === 0) {
                // Eyes
                ctx.fillStyle = '#0f172a';
                const ex1 = x + (this.dir.x === -1 ? 5 : 13);
                const ey1 = y + (this.dir.y === -1 ? 5 : 6);
                const ex2 = x + (this.dir.x === 1 ? 13 : 5);
                const ey2 = y + (this.dir.y === 1 ? 14 : 13);
                ctx.beginPath();
                ctx.arc(ex1, ey1, 2, 0, Math.PI * 2);
                ctx.arc(ex2, ey2, 2, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        // Floating player name label above the snake head (from Pygame snakes/index.py)
        const head = this.snake[0];
        if (head) {
            ctx.font = '600 11px "Inter", sans-serif';
            ctx.textAlign = 'center';
            const labelX = Math.max(36, Math.min(this.canvas.width - 36, head.x * CELL + CELL / 2));
            const labelY = head.y > 1 ? head.y * CELL - 6 : head.y * CELL + CELL + 13;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.fillText(arcadeStore.data.playerName, labelX, labelY);
        }
    }
}
