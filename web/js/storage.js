// Local high score persistence and optional sound manager

const KEY = 'python_games_arcade_v1';

const defaultData = () => ({
    playerName: 'Melvs',
    tetrisHigh: { score: 0, name: '—' },
    snakeHigh: { score: 0, name: '—' },
    checkersWins: { dark: 0, red: 0 }
});

export const arcadeStore = {
    data: (() => {
        try {
            const raw = localStorage.getItem(KEY);
            if (!raw) return defaultData();
            return { ...defaultData(), ...JSON.parse(raw) };
        } catch {
            return defaultData();
        }
    })(),

    save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(this.data));
        } catch {
            // Ignore storage restrictions
        }
    },

    setPlayerName(name) {
        this.data.playerName = (name || 'Player').trim().slice(0, 16) || 'Player';
        this.save();
    },

    recordTetris(score) {
        if (score > this.data.tetrisHigh.score) {
            this.data.tetrisHigh = { score, name: this.data.playerName };
            this.save();
            return true;
        }
        return false;
    },

    recordSnake(score) {
        if (score > this.data.snakeHigh.score) {
            this.data.snakeHigh = { score, name: this.data.playerName };
            this.save();
            return true;
        }
        return false;
    },

    recordCheckersWin(team) {
        if (team === 'D') this.data.checkersWins.dark += 1;
        else this.data.checkersWins.red += 1;
        this.save();
    }
};

class SoundController {
    constructor() {
        this.enabled = false;
        this.clickAudio = new Audio('./Sounds/click.mp3');
        this.bgmAudio = new Audio('./Sounds/tetris.mp3');
        this.bgmAudio.loop = true;
        this.bgmAudio.volume = 0.25;
        this.clickAudio.volume = 0.45;
    }

    toggle() {
        this.enabled = !this.enabled;
        if (!this.enabled) {
            this.stopBgm();
        }
        return this.enabled;
    }

    playClick() {
        if (!this.enabled) return;
        try {
            this.clickAudio.currentTime = 0;
            this.clickAudio.play().catch(() => {});
        } catch {}
    }

    startTetrisBgm() {
        if (!this.enabled) return;
        try {
            this.bgmAudio.play().catch(() => {});
        } catch {}
    }

    stopBgm() {
        try {
            this.bgmAudio.pause();
            this.bgmAudio.currentTime = 0;
        } catch {}
    }
}

export const sound = new SoundController();
