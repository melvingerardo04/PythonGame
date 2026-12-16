// Main Arcade Hub Controller for Python Games Collection

import { arcadeStore, sound } from './storage.js';
import { TetrisGame } from './tetris.js';
import { SnakeGame } from './snake.js';
import { CheckersGame } from './checkers.js';

const GAME_META = {
    tetris: {
        title: 'Tetris',
        desc: 'Stack falling tetrominoes, hold pieces, clear lines, and climb through Easy, Medium, and Hard difficulties.'
    },
    snake: {
        title: 'Snake',
        desc: 'Steer the growing snake to eat apples without colliding with your tail. Supports Wrap-Around and Solid Wall modes.'
    },
    checkers: {
        title: 'Checkers',
        desc: 'Classic 8x8 strategy board game with legal-move highlights, multi-jump captures, King promotion, and Computer AI or 2-Player mode.'
    }
};

let activeGame = 'tetris';

const headingEl = document.getElementById('active-game-heading');
const descEl = document.getElementById('active-game-desc');
const playerInput = document.getElementById('player-name-input');
const soundBtn = document.getElementById('btn-sound-toggle');

function refreshHighScores() {
    const d = arcadeStore.data;
    document.getElementById('hs-tetris-val').textContent = d.tetrisHigh.score.toLocaleString();
    document.getElementById('hs-tetris-name').textContent = d.tetrisHigh.name;
    document.getElementById('hs-snake-val').textContent = String(d.snakeHigh.score);
    document.getElementById('hs-snake-name').textContent = d.snakeHigh.name;
    document.getElementById('hs-checkers-val').textContent = `${d.checkersWins.dark} / ${d.checkersWins.red}`;
}

const tetris = new TetrisGame({ onScoreUpdate: refreshHighScores });
const snake = new SnakeGame({ onScoreUpdate: refreshHighScores });
const checkers = new CheckersGame({ onScoreUpdate: refreshHighScores });

function switchGame(gameKey) {
    if (!GAME_META[gameKey]) return;
    sound.playClick();

    // Pause active real-time games when switching away
    if (activeGame === 'tetris' && gameKey !== 'tetris') tetris.pause();
    if (activeGame === 'snake' && gameKey !== 'snake') snake.pause();

    activeGame = gameKey;
    headingEl.textContent = GAME_META[gameKey].title;
    descEl.textContent = GAME_META[gameKey].desc;

    document.querySelectorAll('.game-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-game') === gameKey);
    });
    document.querySelectorAll('.game-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === `panel-${gameKey}`);
    });
}

document.querySelectorAll('.game-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchGame(btn.getAttribute('data-game')));
});

// Player name binding
playerInput.value = arcadeStore.data.playerName;
playerInput.addEventListener('input', (e) => {
    arcadeStore.setPlayerName(e.target.value);
    snake.draw();
    checkers.updateHUD();
});

// Sound toggle
soundBtn.addEventListener('click', () => {
    const on = sound.toggle();
    soundBtn.textContent = `Sound: ${on ? 'On' : 'Off'}`;
    soundBtn.setAttribute('aria-pressed', String(on));
    if (on) {
        sound.playClick();
        if (activeGame === 'tetris' && tetris.state === 'running') {
            sound.startTetrisBgm();
        }
    }
});

// Global keyboard router (ignores keystrokes while typing in player name)
window.addEventListener('keydown', (e) => {
    if (document.activeElement === playerInput) return;
    if (activeGame === 'tetris') tetris.handleKey(e);
    else if (activeGame === 'snake') snake.handleKey(e);
});

refreshHighScores();
