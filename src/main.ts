import './ui/styles.css';
import { ARENAS, getArenaById } from './data/arenas';
import { BOOKS, getBookCoverUrl } from './data/books';
import { OPPONENTS, getOpponentsForArena } from './data/opponents';
import { SKINS, getSkinById } from './data/skins';
import {
  loadAdaptiveProfile,
  loadSaveProgress,
  markArenaCleared,
  persistSaveProgress,
  recordAdaptiveMatch,
  unlockSkinsForWins,
} from './engine/adaptive';
import { audio } from './engine/audio';
import { DuelEngine, HudSnapshot } from './engine/gameEngine';
import { renderSkinPreview } from './engine/pixelRenderer';
import {
  AdaptiveProfile,
  ArenaDef,
  BookDef,
  GameMode,
  MatchSummary,
  OpponentDef,
  SaveProgress,
  ScreenState,
} from './types';

class DuelApp {
  private root: HTMLElement;
  private screen: ScreenState = 'title';
  private save: SaveProgress;
  private adaptive: AdaptiveProfile;

  private engine: DuelEngine | null = null;
  private currentMode: GameMode = 'arena';
  private currentArena: ArenaDef = ARENAS[0];
  private currentOpponentIndex = 0; // 0 or 1 within arena, or 0..15 in survival
  private currentOpponent: OpponentDef = OPPONENTS[0];

  private matchSummary: MatchSummary | null = null;
  private activeChapterIdx = 0;
  private vaultViewingBook: BookDef | null = null;
  private buffToastTimer: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.save = loadSaveProgress();
    this.adaptive = loadAdaptiveProfile();
    audio.setConfig(this.save.soundEnabled, this.save.bgmEnabled);
    this.bindKeyboard();
    this.render();
    this.exposeTestHook();
  }

  private exposeTestHook(): void {
    (window as unknown as Record<string, unknown>).__duelApp = {
      startArena: (arenaId = 'monas') => this.startArenaMatch(getArenaById(arenaId), 0),
      triggerAction: (act: 'punch' | 'kick' | 'garuda' | 'silat' | 'skin-special' | 'ulti' | 'jump') => {
        this.engine?.triggerAction(act);
      },
      showRewardPreview: (won = true) => {
        this.handleMatchEnd({
          won,
          playerRounds: won ? 2 : 1,
          enemyRounds: won ? 1 : 2,
          maxCombo: 6,
          damageDealt: 188,
          hpRatioRemaining: won ? 0.62 : 0,
          survivalWave: 1,
        });
      },
    };
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'fighting' || !this.engine) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || k === 'arrowleft') { e.preventDefault(); this.engine.setInput('left', true); }
      else if (k === 'd' || k === 'arrowright') { e.preventDefault(); this.engine.setInput('right', true); }
      else if (k === 'w' || k === 'arrowup' || k === ' ') { e.preventDefault(); this.engine.triggerAction('jump'); }
      else if (k === 's' || k === 'arrowdown' || k === 'shift') { e.preventDefault(); this.engine.setInput('block', true); }
      else if (k === 'j') { e.preventDefault(); this.engine.triggerAction('punch'); }
      else if (k === 'k') { e.preventDefault(); this.engine.triggerAction('kick'); }
      else if (k === 'u') { e.preventDefault(); this.engine.triggerAction('garuda'); }
      else if (k === 'i') { e.preventDefault(); this.engine.triggerAction('silat'); }
      else if (k === 'o') { e.preventDefault(); this.engine.triggerAction('skin-special'); }
      else if (k === 'l') { e.preventDefault(); this.engine.triggerAction('ulti'); }
    });

    window.addEventListener('keyup', (e) => {
      if (!this.engine) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || k === 'arrowleft') this.engine.setInput('left', false);
      else if (k === 'd' || k === 'arrowright') this.engine.setInput('right', false);
      else if (k === 's' || k === 'arrowdown' || k === 'shift') this.engine.setInput('block', false);
    });
  }

  private pickRewardBook(won: boolean): { book: BookDef; isNew: boolean } {
    const locked = BOOKS.filter((b) => !this.save.unlockedBooks.includes(b.id));
    if (won && locked.length > 0) {
      const chosen = locked[0];
      this.save.unlockedBooks.push(chosen.id);
      persistSaveProgress(this.save);
      return { book: chosen, isNew: true };
    }
    // Consolation book or replay book
    const pool = locked.length > 0 ? locked : BOOKS;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (!this.save.unlockedBooks.includes(chosen.id)) {
      this.save.unlockedBooks.push(chosen.id);
      persistSaveProgress(this.save);
      return { book: chosen, isNew: true };
    }
    return { book: chosen, isNew: false };
  }

  private startArenaMatch(arena: ArenaDef, oppIdx = 0): void {
    audio.unlock();
    if (this.save.bgmEnabled) audio.startBgm();
    this.currentMode = 'arena';
    this.currentArena = arena;
    const foes = getOpponentsForArena(arena.id);
    this.currentOpponentIndex = Math.min(oppIdx, foes.length - 1);
    this.currentOpponent = foes[this.currentOpponentIndex];
    this.screen = 'fighting';
    this.render();
    this.mountFightEngine();
  }

  private startSurvivalMatch(): void {
    audio.unlock();
    if (this.save.bgmEnabled) audio.startBgm();
    this.currentMode = 'survival';
    this.currentOpponentIndex = 0;
    this.currentOpponent = OPPONENTS[0];
    this.currentArena = getArenaById(this.currentOpponent.arenaId);
    this.screen = 'fighting';
    this.render();
    this.mountFightEngine();
  }

  private mountAttractEngine(): void {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    this.engine?.stop();
    const skin = getSkinById(this.save.selectedSkin);
    this.engine = new DuelEngine(canvas, {
      onHudUpdate: () => {},
      onBuffToast: () => {},
      onMatchEnd: () => {},
    });
    this.engine.startAttract(ARENAS[0], skin, OPPONENTS[0], this.adaptive);
  }

  private mountFightEngine(): void {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    this.engine?.stop();
    const skin = getSkinById(this.save.selectedSkin);
    this.engine = new DuelEngine(canvas, {
      onHudUpdate: (hud) => this.updateHudDom(hud),
      onBuffToast: (label, desc) => this.showBuffToast(label, desc),
      onMatchEnd: (res) => this.handleMatchEnd(res),
      onSurvivalNextWave: (waveCompleted) => {
        const nextIdx = waveCompleted;
        if (nextIdx >= OPPONENTS.length) return null;
        this.currentOpponentIndex = nextIdx;
        this.currentOpponent = OPPONENTS[nextIdx];
        this.currentArena = getArenaById(this.currentOpponent.arenaId);
        const topTitle = document.getElementById('top-arena-title');
        if (topTitle) topTitle.textContent = `WAVE ${nextIdx + 1} • ${this.currentArena.name.toUpperCase()}`;
        return this.currentOpponent;
      },
    });
    this.engine.startMatch(
      this.currentMode,
      this.currentArena,
      skin,
      this.currentOpponent,
      this.adaptive,
      1
    );
  }

  private handleMatchEnd(res: {
    won: boolean;
    playerRounds: number;
    enemyRounds: number;
    maxCombo: number;
    damageDealt: number;
    hpRatioRemaining: number;
    survivalWave: number;
  }): void {
    this.engine?.setPaused(true);
    this.adaptive = recordAdaptiveMatch(res.won, res.hpRatioRemaining);

    let unlockedSkinId = null;
    if (res.won) {
      markArenaCleared(this.save, this.currentArena.id);
      unlockedSkinId = unlockSkinsForWins(this.save, this.adaptive.wins);
    }
    if (this.currentMode === 'survival' && res.survivalWave > this.save.bestSurvivalWave) {
      this.save.bestSurvivalWave = res.survivalWave;
      persistSaveProgress(this.save);
    }

    const { book, isNew } = this.pickRewardBook(res.won);
    this.activeChapterIdx = 0;
    this.matchSummary = {
      won: res.won,
      mode: this.currentMode,
      arena: this.currentArena,
      opponent: this.currentOpponent,
      playerRounds: res.playerRounds,
      enemyRounds: res.enemyRounds,
      maxCombo: res.maxCombo,
      damageDealt: res.damageDealt,
      survivalWave: res.survivalWave,
      rewardBook: book,
      isNewBook: isNew,
      isConsolation: !res.won,
      newlyUnlockedSkin: unlockedSkinId ? getSkinById(unlockedSkinId) : null,
    };
    this.screen = 'match-result';
    this.renderMatchResultOverlay();
  }

  private showBuffToast(label: string, desc: string): void {
    const el = document.getElementById('buff-toast');
    if (!el) return;
    el.innerHTML = `<div class="buff-toast-title">⚡ ${label}</div><div class="buff-toast-desc">${desc}</div>`;
    el.style.display = 'block';
    if (this.buffToastTimer !== null) clearTimeout(this.buffToastTimer);
    this.buffToastTimer = window.setTimeout(() => {
      el.style.display = 'none';
    }, 2200);
  }

  private updateHudDom(hud: HudSnapshot): void {
    const setW = (id: string, pct: number) => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    };
    const p1Pct = (hud.p1Hp / hud.p1MaxHp) * 100;
    const p1Ghost = (hud.p1GhostHp / hud.p1MaxHp) * 100;
    const p2Pct = (hud.p2Hp / hud.p2MaxHp) * 100;
    const p2Ghost = (hud.p2GhostHp / hud.p2MaxHp) * 100;

    setW('p1-hp', p1Pct);
    setW('p1-ghost', p1Ghost);
    setW('p1-en', hud.p1Energy);
    setW('p2-hp', p2Pct);
    setW('p2-ghost', p2Ghost);
    setW('p2-en', hud.p2Energy);

    const p1HpEl = document.getElementById('p1-hp');
    const p2HpEl = document.getElementById('p2-hp');
    p1HpEl?.classList.toggle('danger', p1Pct <= 28);
    p2HpEl?.classList.toggle('danger', p2Pct <= 28);

    const p1EnEl = document.getElementById('p1-en');
    p1EnEl?.classList.toggle('full', hud.p1Energy >= 100);

    const timerEl = document.getElementById('hud-timer');
    if (timerEl) timerEl.textContent = String(hud.timer).padStart(2, '0');

    const subEl = document.getElementById('hud-round-sub');
    if (subEl) subEl.textContent = hud.mode === 'survival' ? `W${hud.survivalWave}` : `R${hud.roundNumber}`;

    const p1NameEl = document.getElementById('p1-name');
    if (p1NameEl) p1NameEl.textContent = hud.p1Name;
    const p2NameEl = document.getElementById('p2-name');
    if (p2NameEl) p2NameEl.textContent = hud.p2Name;

    const p1Pips = document.getElementById('p1-pips');
    if (p1Pips) {
      p1Pips.innerHTML = `<span class="${hud.p1Rounds >= 1 ? 'lit' : ''}">★</span><span class="${hud.p1Rounds >= 2 ? 'lit' : ''}">★</span>`;
    }
    const p2Pips = document.getElementById('p2-pips');
    if (p2Pips) {
      p2Pips.innerHTML = `<span class="${hud.p2Rounds >= 1 ? 'lit' : ''}">★</span><span class="${hud.p2Rounds >= 2 ? 'lit' : ''}">★</span>`;
    }

    const banner = document.getElementById('stage-banner');
    const bannerText = document.getElementById('stage-banner-text');
    if (banner && bannerText) {
      banner.style.display = hud.bannerText ? 'flex' : 'none';
      bannerText.textContent = hud.bannerText;
    }

    const comboEl = document.getElementById('combo-badge');
    if (comboEl) {
      comboEl.style.display = hud.comboCount >= 2 ? 'block' : 'none';
      comboEl.textContent = `${hud.comboCount} HIT!`;
    }

    // Highlight energy-ready buttons
    document.getElementById('btn-garuda')?.classList.toggle('ready', hud.p1Energy >= 25);
    document.getElementById('btn-silat')?.classList.toggle('ready', hud.p1Energy >= 25);
    document.getElementById('btn-skin')?.classList.toggle('ready', hud.p1Energy >= 35);
    document.getElementById('btn-ulti')?.classList.toggle('ready', hud.p1Energy >= 100);
  }

  private renderTopBar(centerLabel: string, showBack = false): string {
    return `
      <header class="top-bar">
        <div class="brand-badge">SEMUAIDE GITHUB</div>
        <div class="top-center" id="top-arena-title">${centerLabel}</div>
        <div class="top-actions">
          <button class="icon-btn" id="btn-toggle-sfx" title="Suara">${this.save.soundEnabled ? 'SFX' : 'MUTE'}</button>
          ${showBack ? '<button class="icon-btn" id="btn-back-menu">MENU</button>' : ''}
        </div>
      </header>
    `;
  }

  private bindTopBarActions(): void {
    document.getElementById('btn-toggle-sfx')?.addEventListener('click', () => {
      this.save.soundEnabled = !this.save.soundEnabled;
      this.save.bgmEnabled = this.save.soundEnabled;
      audio.setConfig(this.save.soundEnabled, this.save.bgmEnabled);
      persistSaveProgress(this.save);
      const btn = document.getElementById('btn-toggle-sfx');
      if (btn) btn.textContent = this.save.soundEnabled ? 'SFX' : 'MUTE';
    });

    document.getElementById('btn-back-menu')?.addEventListener('click', () => {
      audio.sfxClick();
      audio.stopBgm();
      this.engine?.stop();
      this.screen = 'title';
      this.render();
    });
  }

  private render(): void {
    if (this.screen === 'title') {
      this.renderTitleScreen();
    } else if (this.screen === 'arena-select') {
      this.renderArenaSelect();
    } else if (this.screen === 'skin-select') {
      this.renderSkinSelect();
    } else if (this.screen === 'book-vault') {
      this.renderBookVault();
    } else if (this.screen === 'fighting') {
      this.renderFightScreen();
    }
  }

  private renderTitleScreen(): void {
    const activeSkin = getSkinById(this.save.selectedSkin);
    this.root.innerHTML = `
      ${this.renderTopBar(this.adaptive.rankLabel, false)}
      <div class="stage-wrap">
        <canvas id="game-canvas"></canvas>
      </div>
      <main class="title-screen">
        <div class="title-hero">
          <h1 class="title-logo">DUEL</h1>
          <div class="title-sub">TARUNG 8-BIT • ARCADE 1V1</div>
        </div>

        <div class="title-stats">
          <div class="stat-chip">
            <div class="stat-chip-label">JAGOAN</div>
            <div class="stat-chip-val">${activeSkin.name.split(' ')[0].toUpperCase()}</div>
          </div>
          <div class="stat-chip">
            <div class="stat-chip-label">MENANG</div>
            <div class="stat-chip-val">${this.adaptive.wins}</div>
          </div>
          <div class="stat-chip">
            <div class="stat-chip-label">PUSTAKA</div>
            <div class="stat-chip-val">${this.save.unlockedBooks.length}/${BOOKS.length}</div>
          </div>
        </div>

        <div class="menu-stack">
          <button class="arcade-btn" id="menu-arena">
            <div>
              <div class="arcade-btn-main">PILIH ARENA</div>
              <div class="arcade-btn-sub">8 Lokasi Ikonik Nusantara • Best of 3</div>
            </div>
            <span class="arcade-btn-tag">${this.save.clearedArenas.length}/8 ★</span>
          </button>

          <button class="arcade-btn" id="menu-survival">
            <div>
              <div class="arcade-btn-main">LAWAN SEMUA</div>
              <div class="arcade-btn-sub">Mode Survival 16 Lawan Tanpa Henti</div>
            </div>
            <span class="arcade-btn-tag">REKOR W${this.save.bestSurvivalWave}</span>
          </button>

          <button class="arcade-btn secondary" id="menu-skin">
            <div>
              <div class="arcade-btn-main">PILIH SKIN</div>
              <div class="arcade-btn-sub">8 Jagoan & Jurus Skin Unik</div>
            </div>
            <span class="arcade-btn-tag">${this.save.unlockedSkins.length}/8</span>
          </button>

          <button class="arcade-btn secondary" id="menu-books">
            <div>
              <div class="arcade-btn-main">PUSTAKA BUKU</div>
              <div class="arcade-btn-sub">20 Buku Best-Seller Strategi & Bela Diri</div>
            </div>
            <span class="arcade-btn-tag">${this.save.unlockedBooks.length}/20</span>
          </button>
        </div>
      </main>
    `;

    this.bindTopBarActions();
    this.mountAttractEngine();

    document.getElementById('menu-arena')?.addEventListener('click', () => {
      audio.unlock();
      audio.sfxClick();
      this.engine?.stop();
      this.screen = 'arena-select';
      this.render();
    });
    document.getElementById('menu-survival')?.addEventListener('click', () => {
      audio.unlock();
      audio.sfxClick();
      this.startSurvivalMatch();
    });
    document.getElementById('menu-skin')?.addEventListener('click', () => {
      audio.unlock();
      audio.sfxClick();
      this.engine?.stop();
      this.screen = 'skin-select';
      this.render();
    });
    document.getElementById('menu-books')?.addEventListener('click', () => {
      audio.unlock();
      audio.sfxClick();
      this.engine?.stop();
      this.screen = 'book-vault';
      this.render();
    });
  }

  private renderArenaSelect(): void {
    const cardsHtml = ARENAS.map((a, idx) => {
      const foes = getOpponentsForArena(a.id);
      const cleared = this.save.clearedArenas.includes(a.id);
      return `
        <button class="arena-card" data-arena="${a.id}">
          <div class="arena-swatch" style="background: linear-gradient(180deg, ${a.skyTop}, ${a.skyMid} 55%, ${a.skyBot} 78%, ${a.groundTop} 79%);"></div>
          <div>
            <div class="arena-card-name">${idx + 1}. ${a.name.toUpperCase()}</div>
            <div class="arena-card-sub">${a.subtitle} • ${a.region}</div>
            <div class="arena-card-foes">Lawan: ${foes.map((f) => f.name).join(' / ')}</div>
          </div>
          <span class="arcade-btn-tag">${cleared ? '★ LULUS' : 'TARUNG'}</span>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      ${this.renderTopBar('PILIH ARENA', true)}
      <section class="sub-screen">
        <div class="sub-header">
          <div class="sub-title">8 ARENA NUSANTARA</div>
          <span class="arcade-btn-tag">${this.adaptive.rankLabel}</span>
        </div>
        <div class="scroll-area">
          <div class="arena-grid">${cardsHtml}</div>
        </div>
      </section>
    `;

    this.bindTopBarActions();
    this.root.querySelectorAll<HTMLButtonElement>('.arena-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.sfxClick();
        const id = btn.dataset.arena;
        if (id) this.startArenaMatch(getArenaById(id), 0);
      });
    });
  }

  private renderSkinSelect(): void {
    const cardsHtml = SKINS.map((s) => {
      const unlocked = this.save.unlockedSkins.includes(s.id);
      const selected = this.save.selectedSkin === s.id;
      return `
        <button class="skin-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-skin="${s.id}">
          <canvas class="skin-preview-canvas" width="72" height="64" data-preview-skin="${s.id}"></canvas>
          <div class="skin-name">${s.name}</div>
          <div class="skin-jurus">Jurus: ${s.jurusName}</div>
          <div class="skin-lock-tag">
            ${selected ? '★ DIPAKAI' : unlocked ? 'PILIH SKIN' : `MENANG ${s.unlockWins}×`}
          </div>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      ${this.renderTopBar('PILIH SKIN', true)}
      <section class="sub-screen">
        <div class="sub-header">
          <div class="sub-title">8 JAGOAN NUSANTARA</div>
          <span class="arcade-btn-tag">${this.save.unlockedSkins.length}/8 AKTIF</span>
        </div>
        <div class="scroll-area">
          <div class="skin-grid">${cardsHtml}</div>
        </div>
      </section>
    `;

    this.bindTopBarActions();
    this.root.querySelectorAll<HTMLCanvasElement>('[data-preview-skin]').forEach((c) => {
      const id = c.dataset.previewSkin as SaveProgress['selectedSkin'];
      renderSkinPreview(c, getSkinById(id));
    });

    this.root.querySelectorAll<HTMLButtonElement>('.skin-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.skin as SaveProgress['selectedSkin'];
        if (!this.save.unlockedSkins.includes(id)) {
          audio.sfxBlock();
          return;
        }
        audio.sfxClick();
        this.save.selectedSkin = id;
        persistSaveProgress(this.save);
        this.renderSkinSelect();
      });
    });
  }

  private renderBookVault(): void {
    const itemsHtml = BOOKS.map((b, idx) => {
      const unlocked = this.save.unlockedBooks.includes(b.id);
      return `
        <button class="vault-item ${unlocked ? 'unlocked' : ''}" data-book="${b.id}">
          <div class="vault-thumb">
            <img src="${getBookCoverUrl(b.isbn)}" alt="${b.title}" loading="lazy"
                 onerror="this.style.display='none'" />
          </div>
          <div>
            <div class="arena-card-name">${idx + 1}. ${b.title}</div>
            <div class="arena-card-sub">${b.author} • ${b.category}</div>
            <div class="arena-card-foes">${unlocked ? '6 Bab Siap Dibaca' : 'Menangkan duel untuk membuka'}</div>
          </div>
          <span class="arcade-btn-tag">${unlocked ? 'BACA' : 'TERKUNCI'}</span>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      ${this.renderTopBar('PUSTAKA BUKU', true)}
      <section class="sub-screen">
        <div class="sub-header">
          <div class="sub-title">KOLEKSI BEST-SELLER</div>
          <span class="arcade-btn-tag">${this.save.unlockedBooks.length}/20</span>
        </div>
        <div class="scroll-area">
          <div class="book-vault-list">${itemsHtml}</div>
        </div>
      </section>
      <div id="vault-modal-host"></div>
    `;

    this.bindTopBarActions();
    this.root.querySelectorAll<HTMLButtonElement>('.vault-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = BOOKS.find((x) => x.id === btn.dataset.book);
        if (!b) return;
        audio.sfxClick();
        this.vaultViewingBook = b;
        this.activeChapterIdx = 0;
        this.renderVaultBookModal();
      });
    });
  }

  private renderVaultBookModal(): void {
    const host = document.getElementById('vault-modal-host');
    const b = this.vaultViewingBook;
    if (!host || !b) return;
    const unlocked = this.save.unlockedBooks.includes(b.id);
    const chap = b.chapters[this.activeChapterIdx] ?? b.chapters[0];

    host.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head">
            <div class="modal-head-title">PUSTAKA BUKU</div>
            <div class="modal-head-sub">${b.category} • ${unlocked ? 'TERBUKA' : 'PRATINJAU'}</div>
          </div>
          <div class="modal-body">
            ${this.renderBookCardHtml(b, chap, false)}
          </div>
          <div class="modal-foot">
            <button class="foot-btn full-span" id="close-vault-book">TUTUP BUKU</button>
          </div>
        </div>
      </div>
    `;

    this.bindChapterTabs(host, () => this.renderVaultBookModal());
    document.getElementById('close-vault-book')?.addEventListener('click', () => {
      audio.sfxClick();
      host.innerHTML = '';
      this.vaultViewingBook = null;
    });
  }

  private renderFightScreen(): void {
    const skin = getSkinById(this.save.selectedSkin);
    const topLabel = this.currentMode === 'survival'
      ? `SURVIVAL • ${this.currentArena.name.toUpperCase()}`
      : this.currentArena.name.toUpperCase();

    this.root.innerHTML = `
      ${this.renderTopBar(topLabel, true)}

      <section class="fight-hud">
        <div class="hud-row">
          <div class="fighter-hud p1">
            <div class="fighter-meta">
              <span class="fighter-name" id="p1-name">${skin.name}</span>
              <span class="round-pips" id="p1-pips"><span>★</span><span>★</span></span>
            </div>
            <div class="hp-track">
              <div class="hp-ghost" id="p1-ghost" style="width:100%"></div>
              <div class="hp-fill" id="p1-hp" style="width:100%"></div>
            </div>
            <div class="en-row">
              <span class="en-label">EN</span>
              <div class="en-track"><div class="en-fill" id="p1-en" style="width:35%"></div></div>
            </div>
          </div>

          <div class="timer-box">
            <div class="timer-val" id="hud-timer">60</div>
            <div class="timer-sub" id="hud-round-sub">R1</div>
          </div>

          <div class="fighter-hud p2">
            <div class="fighter-meta">
              <span class="fighter-name" id="p2-name">${this.currentOpponent.name}</span>
              <span class="round-pips" id="p2-pips"><span>★</span><span>★</span></span>
            </div>
            <div class="hp-track">
              <div class="hp-ghost" id="p2-ghost" style="width:100%"></div>
              <div class="hp-fill" id="p2-hp" style="width:100%"></div>
            </div>
            <div class="en-row">
              <span class="en-label">EN</span>
              <div class="en-track"><div class="en-fill" id="p2-en" style="width:20%"></div></div>
            </div>
          </div>
        </div>
      </section>

      <div class="stage-wrap">
        <canvas id="game-canvas"></canvas>
        <div class="combo-badge" id="combo-badge" style="display:none">2 HIT!</div>
        <div class="buff-toast" id="buff-toast" style="display:none"></div>
        <div class="stage-banner" id="stage-banner" style="display:none">
          <div class="stage-banner-text" id="stage-banner-text">RONDE 1</div>
        </div>
      </div>

      <section class="controls-panel">
        <div class="controls-status">
          <span>AI Adaptif: <strong>${this.adaptive.rankLabel}</strong></span>
          <span>Jurus: <strong>${skin.jurusName}</strong></span>
        </div>

        <div class="combo-strip">
          <span><b>3 HIT</b> Angin Silat</span>
          <span><b>5 HIT</b> Semangat Garuda</span>
          <span><b>3 TANGKIS</b> Baja</span>
        </div>

        <div class="pad-grid">
          <div class="dpad-cluster">
            <button class="pad-btn move-btn" id="btn-jump">▲<span class="btn-sub">LOMPAT</span></button>
            <button class="pad-btn move-btn" id="btn-block">🛡<span class="btn-sub">TANGKIS</span></button>
            <button class="pad-btn move-btn" id="btn-left">◀<span class="btn-sub">KIRI</span></button>
            <button class="pad-btn move-btn" id="btn-right">▶<span class="btn-sub">KANAN</span></button>
          </div>

          <div class="action-cluster">
            <button class="pad-btn atk-punch" id="btn-punch">PUKUL<span class="btn-sub">J • Cepat</span></button>
            <button class="pad-btn atk-kick" id="btn-kick">TENDANG<span class="btn-sub">K • Kuat</span></button>
            <button class="pad-btn atk-special ready" id="btn-garuda">GARUDA<span class="btn-sub">U • 25 EN</span></button>
            <button class="pad-btn atk-special ready" id="btn-silat">SILAT<span class="btn-sub">I • 25 EN</span></button>
            <button class="pad-btn atk-skin ready" id="btn-skin">JURUS<span class="btn-sub">O • 35 EN</span></button>
            <button class="pad-btn atk-ulti" id="btn-ulti">ULTI<span class="btn-sub">L • 100 EN</span></button>
          </div>
        </div>

        <div class="kb-hint">Keyboard: WASD/Panah + J/K/U/I/O/L</div>
      </section>

      <div id="result-modal-host"></div>
    `;

    this.bindTopBarActions();
    this.bindTouchControls();
  }

  private bindTouchControls(): void {
    const bindHold = (id: string, key: 'left' | 'right' | 'block') => {
      const el = document.getElementById(id);
      if (!el) return;
      const start = (e: Event) => {
        e.preventDefault();
        audio.unlock();
        el.classList.add('pressed');
        this.engine?.setInput(key, true);
      };
      const end = (e: Event) => {
        e.preventDefault();
        el.classList.remove('pressed');
        this.engine?.setInput(key, false);
      };
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointerleave', end);
      el.addEventListener('pointercancel', end);
    };

    const bindTap = (id: string, action: 'punch' | 'kick' | 'garuda' | 'silat' | 'skin-special' | 'ulti' | 'jump') => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        el.classList.add('pressed');
        this.engine?.triggerAction(action);
      });
      const release = () => el.classList.remove('pressed');
      el.addEventListener('pointerup', release);
      el.addEventListener('pointerleave', release);
      el.addEventListener('pointercancel', release);
    };

    bindHold('btn-left', 'left');
    bindHold('btn-right', 'right');
    bindHold('btn-block', 'block');
    bindTap('btn-jump', 'jump');
    bindTap('btn-punch', 'punch');
    bindTap('btn-kick', 'kick');
    bindTap('btn-garuda', 'garuda');
    bindTap('btn-silat', 'silat');
    bindTap('btn-skin', 'skin-special');
    bindTap('btn-ulti', 'ulti');
  }

  private renderBookCardHtml(book: BookDef, chapter: BookDef['chapters'][number], isConsolation: boolean): string {
    const coverUrl = getBookCoverUrl(book.isbn);
    const tabs = book.chapters
      .map((c, idx) => `<button class="chap-tab ${idx === this.activeChapterIdx ? 'active' : ''}" data-chap="${idx}">BAB ${c.number}</button>`)
      .join('');

    return `
      <div class="book-reward-box">
        <span class="reward-pill ${isConsolation ? 'consolation' : ''}">
          ${isConsolation ? 'BUKU HIBURAN • SINOPSIS 6 BAB' : 'HADIAH BUKU BEST-SELLER'}
        </span>
        <div class="book-header-row">
          <div class="book-cover-frame" style="background:${book.coverAccent}">
            <img class="book-cover-img" src="${coverUrl}" alt="${book.title}"
              onload="if(this.naturalWidth<12){this.style.display='none';this.nextElementSibling.style.display='flex';}"
              onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
            <div class="book-cover-fallback" style="display:none;background:${book.coverAccent}">
              <span>${book.category.toUpperCase()}</span>
              <span>${book.title}</span>
              <span>${book.author}</span>
            </div>
          </div>
          <div>
            <div class="book-title">${book.title}</div>
            <div class="book-author">${book.author} (${book.originalTitle})</div>
            <div class="book-summary">${book.summary}</div>
          </div>
        </div>
        <div class="chapter-tabs">${tabs}</div>
        <div class="chapter-reader">
          <div class="chapter-reader-title">Bab ${chapter.number}: ${chapter.title}</div>
          <div class="chapter-reader-text">${chapter.content}</div>
        </div>
      </div>
    `;
  }

  private bindChapterTabs(container: HTMLElement, rerender: () => void): void {
    container.querySelectorAll<HTMLButtonElement>('.chap-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        audio.sfxClick();
        this.activeChapterIdx = Number(tab.dataset.chap ?? 0);
        rerender();
      });
    });
  }

  private renderMatchResultOverlay(): void {
    const host = document.getElementById('result-modal-host');
    const m = this.matchSummary;
    if (!host || !m) return;
    const chap = m.rewardBook.chapters[this.activeChapterIdx] ?? m.rewardBook.chapters[0];

    const nextArenaIdx = (m.arena.stageIndex + 1) % ARENAS.length;
    const nextArena = ARENAS[nextArenaIdx];

    host.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-head ${m.won ? '' : 'defeat'}">
            <div class="modal-head-title">${m.won ? '🏆 MENANG MUTLAK!' : '💥 KALAH — BANGKIT LAGI!'}</div>
            <div class="modal-head-sub">
              ${m.won ? `${m.opponent.name} tumbang di ${m.arena.name}` : `Tetap dapat 1 Buku Hiburan sebelum tanding ulang!`}
            </div>
          </div>

          <div class="modal-body">
            <div class="match-stats-bar">
              <div class="stat-chip">
                <div class="stat-chip-label">MAX COMBO</div>
                <div class="stat-chip-val">${m.maxCombo} HIT</div>
              </div>
              <div class="stat-chip">
                <div class="stat-chip-label">TOTAL DMG</div>
                <div class="stat-chip-val">${m.damageDealt}</div>
              </div>
              <div class="stat-chip">
                <div class="stat-chip-label">AI RANK</div>
                <div class="stat-chip-val">${this.adaptive.rankLabel.split(' ')[0]}</div>
              </div>
            </div>

            ${m.newlyUnlockedSkin ? `
              <div class="stat-chip" style="border-color: var(--gold); background: #3b0b18;">
                <div class="stat-chip-label">SKIN BARU TERBUKA!</div>
                <div class="stat-chip-val">${m.newlyUnlockedSkin.name.toUpperCase()} — ${m.newlyUnlockedSkin.jurusName}</div>
              </div>
            ` : ''}

            ${this.renderBookCardHtml(m.rewardBook, chap, m.isConsolation)}
          </div>

          <div class="modal-foot">
            <button class="foot-btn" id="btn-rematch">TANDING ULANG</button>
            ${m.won && m.mode === 'arena'
              ? `<button class="foot-btn alt" id="btn-next-arena">ARENA BERIKUTNYA</button>`
              : `<button class="foot-btn alt" id="btn-result-menu">MENU UTAMA</button>`
            }
          </div>
        </div>
      </div>
    `;

    this.bindChapterTabs(host, () => this.renderMatchResultOverlay());

    document.getElementById('btn-rematch')?.addEventListener('click', () => {
      audio.sfxClick();
      if (m.mode === 'survival') {
        this.startSurvivalMatch();
      } else {
        this.startArenaMatch(m.arena, this.currentOpponentIndex);
      }
    });

    document.getElementById('btn-next-arena')?.addEventListener('click', () => {
      audio.sfxClick();
      const foes = getOpponentsForArena(m.arena.id);
      if (this.currentOpponentIndex + 1 < foes.length) {
        this.startArenaMatch(m.arena, this.currentOpponentIndex + 1);
      } else {
        this.startArenaMatch(nextArena, 0);
      }
    });

    document.getElementById('btn-result-menu')?.addEventListener('click', () => {
      audio.sfxClick();
      audio.stopBgm();
      this.engine?.stop();
      this.screen = 'title';
      this.render();
    });
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new DuelApp(appRoot);
}
