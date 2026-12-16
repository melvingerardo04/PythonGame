// Playable 8x8 Checkers adapted from pickgames/checkers/index.py

import { arcadeStore, sound } from './storage.js';

const ROWS = 8;
const CELL = 65; // 8 * 65 = 520px

export class CheckersGame {
    constructor({ onScoreUpdate }) {
        this.onScoreUpdate = onScoreUpdate;
        this.canvas = document.getElementById('checkers-canvas');
        this.ctx = this.canvas.getContext('2d');

        this.overlay = document.getElementById('checkers-overlay');
        this.overlayTitle = document.getElementById('checkers-overlay-title');
        this.overlaySub = document.getElementById('checkers-overlay-sub');
        this.turnDot = document.getElementById('checkers-turn-dot');
        this.turnText = document.getElementById('checkers-turn-text');
        this.statusNote = document.getElementById('checkers-status-note');
        this.darkCountEl = document.getElementById('checkers-dark-count');
        this.redCountEl = document.getElementById('checkers-red-count');
        this.movesCountEl = document.getElementById('checkers-moves-count');

        this.mode = 'ai'; // ai | 2p
        this.aiTimer = null;

        this.reset();
        this.bindUI();
    }

    bindUI() {
        this.canvas.addEventListener('click', (e) => this.handleClick(e));

        document.getElementById('btn-checkers-restart').addEventListener('click', () => {
            sound.playClick();
            this.reset();
        });

        document.getElementById('btn-checkers-playagain').addEventListener('click', () => {
            sound.playClick();
            this.reset();
        });

        document.querySelectorAll('[data-checkers-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
                sound.playClick();
                this.mode = btn.getAttribute('data-checkers-mode');
                document.querySelectorAll('[data-checkers-mode]').forEach((b) =>
                    b.classList.toggle('active', b === btn)
                );
                this.reset();
            });
        });
    }

    reset() {
        clearTimeout(this.aiTimer);
        this.board = Array.from({ length: ROWS }, () => Array(ROWS).fill(null));
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < ROWS; c++) {
                if ((r + c) % 2 === 1) {
                    if (r < 3) this.board[r][c] = { team: 'R', king: false };
                    else if (r > 4) this.board[r][c] = { team: 'D', king: false };
                }
            }
        }
        this.turn = 'D'; // Dark (human) moves first from bottom
        this.selected = null;
        this.legalMoves = [];
        this.chainPiece = null;
        this.movesPlayed = 0;
        this.winner = null;
        this.overlay.classList.add('hidden');
        this.statusNote.textContent = 'Select one of your Dark pieces to highlight valid diagonal moves.';
        this.updateHUD();
        this.draw();
    }

    opposite(team) {
        return team === 'D' ? 'R' : 'D';
    }

    getPieceMoves(r, c, onlyJumps = false) {
        const piece = this.board[r][c];
        if (!piece) return [];

        const dirs = piece.king
            ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
            : piece.team === 'D'
                ? [[-1, -1], [-1, 1]]
                : [[1, -1], [1, 1]];

        const moves = [];
        for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= ROWS) continue;

            if (!onlyJumps && !this.board[nr][nc]) {
                moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, capture: null });
            } else if (this.board[nr][nc] && this.board[nr][nc].team === this.opposite(piece.team)) {
                const jr = r + dr * 2;
                const jc = c + dc * 2;
                if (jr >= 0 && jr < ROWS && jc >= 0 && jc < ROWS && !this.board[jr][jc]) {
                    moves.push({ fromR: r, fromC: c, toR: jr, toC: jc, capture: { r: nr, c: nc } });
                }
            }
        }
        return moves;
    }

    getAllTeamMoves(team) {
        const all = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < ROWS; c++) {
                if (this.board[r][c]?.team === team) {
                    all.push(...this.getPieceMoves(r, c, false));
                }
            }
        }
        return all;
    }

    handleClick(e) {
        if (this.winner) return;
        if (this.mode === 'ai' && this.turn === 'R') return;

        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        const c = Math.floor(((e.clientX - rect.left) * scaleX) / CELL);
        const r = Math.floor(((e.clientY - rect.top) * scaleY) / CELL);
        if (r < 0 || r >= ROWS || c < 0 || c >= ROWS) return;

        // Check if clicking one of the highlighted legal destinations
        const chosen = this.legalMoves.find((m) => m.toR === r && m.toC === c);
        if (chosen) {
            this.executeMove(chosen);
            return;
        }

        // If mid multi-jump chain, only allow moving that chained piece
        if (this.chainPiece && (this.chainPiece.r !== r || this.chainPiece.c !== c)) {
            this.statusNote.textContent = 'Multi-jump available! Continue jumping with your active piece.';
            return;
        }

        // Select own piece
        const clicked = this.board[r][c];
        if (clicked && clicked.team === this.turn) {
            sound.playClick();
            this.selected = { r, c };
            this.legalMoves = this.getPieceMoves(r, c, false);
            if (this.legalMoves.length === 0) {
                this.statusNote.textContent = 'That piece has no open diagonal moves. Pick another piece.';
            } else {
                const jumpCount = this.legalMoves.filter((m) => m.capture).length;
                this.statusNote.textContent = jumpCount > 0
                    ? `Capture jump available! Click a highlighted square.`
                    : `Click a blue highlighted square to move.`;
            }
            this.draw();
        }
    }

    executeMove(move) {
        const piece = this.board[move.fromR][move.fromC];
        this.board[move.toR][move.toC] = piece;
        this.board[move.fromR][move.fromC] = null;
        this.movesPlayed += 1;
        sound.playClick();

        let crowned = false;
        if (piece.team === 'D' && move.toR === 0 && !piece.king) {
            piece.king = true;
            crowned = true;
        } else if (piece.team === 'R' && move.toR === ROWS - 1 && !piece.king) {
            piece.king = true;
            crowned = true;
        }

        if (move.capture) {
            this.board[move.capture.r][move.capture.c] = null;
            // Check for chain capture if not just crowned
            const chainJumps = crowned ? [] : this.getPieceMoves(move.toR, move.toC, true);
            if (chainJumps.length > 0) {
                this.chainPiece = { r: move.toR, c: move.toC };
                this.selected = { r: move.toR, c: move.toC };
                this.legalMoves = chainJumps;
                this.statusNote.textContent = 'Double jump! Another capture is available with the same piece.';
                this.updateHUD();
                this.draw();
                if (this.mode === 'ai' && this.turn === 'R') {
                    this.scheduleAI();
                }
                return;
            }
        }

        this.chainPiece = null;
        this.selected = null;
        this.legalMoves = [];
        this.turn = this.opposite(this.turn);

        if (this.checkVictory()) {
            this.updateHUD();
            this.draw();
            return;
        }

        this.statusNote.textContent = this.turn === 'D'
            ? "Dark's turn — select a piece to move."
            : this.mode === 'ai'
                ? 'Computer (Red) is thinking...'
                : "Red's turn — select a piece to move.";

        this.updateHUD();
        this.draw();

        if (this.mode === 'ai' && this.turn === 'R') {
            this.scheduleAI();
        }
    }

    scheduleAI() {
        clearTimeout(this.aiTimer);
        this.aiTimer = setTimeout(() => {
            if (this.winner || this.turn !== 'R') return;
            const candidates = this.chainPiece
                ? this.getPieceMoves(this.chainPiece.r, this.chainPiece.c, true)
                : this.getAllTeamMoves('R');
            if (candidates.length === 0) {
                this.checkVictory();
                return;
            }
            // Prefer captures, then king promotions, then advancing safely
            const captures = candidates.filter((m) => m.capture);
            const pool = captures.length > 0 ? captures : candidates;
            pool.sort((a, b) => {
                const score = (m) =>
                    (m.capture ? 20 : 0) +
                    (m.toR === ROWS - 1 ? 10 : 0) +
                    (m.toC === 0 || m.toC === ROWS - 1 ? 2 : 0) +
                    Math.random() * 2;
                return score(b) - score(a);
            });
            this.executeMove(pool[0]);
        }, 380);
    }

    countPieces() {
        let dark = 0;
        let red = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < ROWS; c++) {
                if (this.board[r][c]?.team === 'D') dark += 1;
                else if (this.board[r][c]?.team === 'R') red += 1;
            }
        }
        return { dark, red };
    }

    checkVictory() {
        const { dark, red } = this.countPieces();
        let winTeam = null;
        if (red === 0 || (this.turn === 'R' && this.getAllTeamMoves('R').length === 0)) {
            winTeam = 'D';
        } else if (dark === 0 || (this.turn === 'D' && this.getAllTeamMoves('D').length === 0)) {
            winTeam = 'R';
        }
        if (!winTeam) return false;

        this.winner = winTeam;
        arcadeStore.recordCheckersWin(winTeam);
        this.onScoreUpdate();
        const label = winTeam === 'D'
            ? `${arcadeStore.data.playerName} (Dark) Wins!`
            : (this.mode === 'ai' ? 'Computer (Red) Wins!' : 'Red Wins!');
        this.overlayTitle.textContent = label;
        this.overlaySub.textContent = `Match completed in ${this.movesPlayed} moves.`;
        this.overlay.classList.remove('hidden');
        this.statusNote.textContent = label;
        return true;
    }

    updateHUD() {
        const { dark, red } = this.countPieces();
        this.darkCountEl.textContent = String(dark);
        this.redCountEl.textContent = String(red);
        this.movesCountEl.textContent = String(this.movesPlayed);

        this.turnDot.className = `turn-dot ${this.turn === 'D' ? 'dot-dark' : 'dot-red'}`;
        this.turnText.textContent = this.turn === 'D'
            ? `${arcadeStore.data.playerName}'s Turn (Dark)`
            : (this.mode === 'ai' ? 'Computer Turn (Red)' : "Red's Turn (Top)");
    }

    draw() {
        const ctx = this.ctx;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < ROWS; c++) {
                const isDarkSq = (r + c) % 2 === 1;
                let fill = isDarkSq ? '#2c3645' : '#f1ece2';

                if (this.selected && this.selected.r === r && this.selected.c === c) {
                    fill = '#eba834'; // Orange highlight from Melvin's checkers/index.py
                } else if (this.legalMoves.some((m) => m.toR === r && m.toC === c)) {
                    fill = '#38bdf8'; // Blue legal move highlight
                }

                ctx.fillStyle = fill;
                ctx.fillRect(c * CELL, r * CELL, CELL, CELL);

                // Legal move target dot
                const moveHere = this.legalMoves.find((m) => m.toR === r && m.toC === c);
                if (moveHere) {
                    ctx.fillStyle = moveHere.capture ? 'rgba(239, 68, 68, 0.45)' : 'rgba(15, 23, 42, 0.25)';
                    ctx.beginPath();
                    ctx.arc(c * CELL + CELL / 2, r * CELL + CELL / 2, moveHere.capture ? 14 : 9, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Draw piece
                const piece = this.board[r][c];
                if (piece) {
                    const cx = c * CELL + CELL / 2;
                    const cy = r * CELL + CELL / 2;
                    const rad = CELL * 0.37;

                    // Drop shadow
                    ctx.fillStyle = 'rgba(0,0,0,0.3)';
                    ctx.beginPath();
                    ctx.arc(cx, cy + 3, rad, 0, Math.PI * 2);
                    ctx.fill();

                    // Outer rim
                    ctx.fillStyle = piece.team === 'R' ? '#991b1b' : '#0f172a';
                    ctx.beginPath();
                    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
                    ctx.fill();

                    // Inner face
                    ctx.fillStyle = piece.team === 'R' ? '#ef4444' : '#334155';
                    ctx.beginPath();
                    ctx.arc(cx, cy, rad * 0.78, 0, Math.PI * 2);
                    ctx.fill();

                    // Ring detail
                    ctx.strokeStyle = piece.team === 'R' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.22)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(cx, cy, rad * 0.56, 0, Math.PI * 2);
                    ctx.stroke();

                    // King badge
                    if (piece.king) {
                        ctx.fillStyle = '#fbbf24';
                        ctx.font = '700 13px "Space Grotesk", sans-serif';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText('KING', cx, cy + 0.5);
                    }
                }
            }
        }
    }
}
