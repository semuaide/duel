import {
  AdaptiveProfile,
  AfterImage,
  ArenaDef,
  FighterAction,
  FighterState,
  FloatingText,
  GameMode,
  OpponentDef,
  Particle,
  Projectile,
  SkinDef,
} from '../types';
import {
  CANVAS_H,
  CANVAS_W,
  GROUND_Y,
  drawAfterImages,
  drawArena,
  drawFighter,
  drawFloatingTexts,
  drawKoFlash,
  drawParticles,
  drawProjectiles,
} from './pixelRenderer';
import { audio } from './audio';

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  block: boolean;
}

export interface HudSnapshot {
  p1Name: string;
  p2Name: string;
  p2Title: string;
  p1Hp: number;
  p1MaxHp: number;
  p1GhostHp: number;
  p1Energy: number;
  p2Hp: number;
  p2MaxHp: number;
  p2GhostHp: number;
  p2Energy: number;
  p1Rounds: number;
  p2Rounds: number;
  timer: number;
  roundNumber: number;
  comboCount: number;
  bannerText: string;
  survivalWave: number;
  mode: GameMode;
  jurusName: string;
  activeBuff: string;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onBuffToast: (label: string, desc: string) => void;
  onMatchEnd: (result: {
    won: boolean;
    playerRounds: number;
    enemyRounds: number;
    maxCombo: number;
    damageDealt: number;
    hpRatioRemaining: number;
    survivalWave: number;
  }) => void;
  onSurvivalNextWave?: (nextWaveIndex: number) => OpponentDef | null;
}

export class DuelEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;
  private tick = 0;

  private attractMode = true;
  private paused = false;
  private mode: GameMode = 'arena';
  private arena!: ArenaDef;
  private skin!: SkinDef;
  private opponent!: OpponentDef;
  private adaptive!: AdaptiveProfile;

  private p1!: FighterState;
  private p2!: FighterState;
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private afterImages: AfterImage[] = [];
  private nextProjId = 1;

  private input: InputState = { left: false, right: false, jump: false, block: false };

  private p1Rounds = 0;
  private p2Rounds = 0;
  private roundNumber = 1;
  private roundTimer = 60;
  private roundPhase: 'intro' | 'fight' | 'ko' | 'done' = 'intro';
  private phaseTimer = 0;
  private bannerText = '';

  private hitstop = 0;
  private shakeTimer = 0;
  private shakeMag = 0;
  private koFlash = 0;
  private slowMoTimer = 0;

  private aiDecisionTimer = 0;
  private aiMoveDir: -1 | 0 | 1 = 0;
  private aiBlocking = false;

  private maxCombo = 0;
  private totalDamageDealt = 0;
  private survivalWave = 1;
  private lastHudPush = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.callbacks = callbacks;
  }

  public startAttract(arena: ArenaDef, skin: SkinDef, opponent: OpponentDef, adaptive: AdaptiveProfile): void {
    this.attractMode = true;
    this.paused = false;
    this.arena = arena;
    this.skin = skin;
    this.opponent = opponent;
    this.adaptive = adaptive;
    this.p1Rounds = 0;
    this.p2Rounds = 0;
    this.roundNumber = 1;
    this.setupRound();
    this.roundPhase = 'fight';
    this.bannerText = '';
    this.startLoop();
  }

  public startMatch(
    mode: GameMode,
    arena: ArenaDef,
    skin: SkinDef,
    opponent: OpponentDef,
    adaptive: AdaptiveProfile,
    survivalWave = 1
  ): void {
    this.attractMode = false;
    this.paused = false;
    this.mode = mode;
    this.arena = arena;
    this.skin = skin;
    this.opponent = opponent;
    this.adaptive = adaptive;
    this.p1Rounds = 0;
    this.p2Rounds = 0;
    this.roundNumber = 1;
    this.maxCombo = 0;
    this.totalDamageDealt = 0;
    this.survivalWave = survivalWave;
    this.input = { left: false, right: false, jump: false, block: false };
    this.setupRound();
    audio.sfxBell();
    this.startLoop();
    this.pushHud(true);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setInput(key: keyof InputState, active: boolean): void {
    this.input[key] = active;
  }

  public triggerAction(kind: 'punch' | 'kick' | 'garuda' | 'silat' | 'skin-special' | 'ulti' | 'jump'): void {
    if (this.attractMode || this.paused || this.roundPhase !== 'fight') return;
    if (kind === 'jump') {
      this.tryJump(this.p1);
      return;
    }
    this.tryAttack(this.p1, this.p2, kind);
  }

  private setupRound(): void {
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.afterImages = [];
    this.roundTimer = 60;
    this.roundPhase = 'intro';
    this.phaseTimer = 1.25;
    this.bannerText = this.mode === 'survival' ? `RONDE ${this.survivalWave} — SIAP!` : `RONDE ${this.roundNumber}`;
    this.hitstop = 0;
    this.shakeTimer = 0;
    this.koFlash = 0;
    this.slowMoTimer = 0;

    this.p1 = {
      isPlayer: true,
      name: this.skin.name,
      x: 108,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: 100,
      maxHp: 100,
      ghostHp: 100,
      energy: 35,
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      attackHitDone: false,
      comboStep: 0,
      comboCount: 0,
      comboResetTimer: 0,
      blockCount: 0,
      invulnTimer: 0,
      flashTimer: 0,
      animTick: 0,
      speedBuffTimer: 0,
      attackBuffTimer: 0,
      armorBuffTimer: 0,
      palette: this.skin.palette,
      headgear: this.skin.headgear,
      bodyType: 'normal',
      skinId: this.skin.id,
      jurusType: this.skin.jurusType,
    };

    const enemyMaxHp = Math.round(this.opponent.maxHp * (0.9 + this.adaptive.skillRating * 0.12));
    this.p2 = {
      isPlayer: false,
      name: this.opponent.name,
      x: 276,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: enemyMaxHp,
      maxHp: enemyMaxHp,
      ghostHp: enemyMaxHp,
      energy: 20,
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      attackHitDone: false,
      comboStep: 0,
      comboCount: 0,
      comboResetTimer: 0,
      blockCount: 0,
      invulnTimer: 0,
      flashTimer: 0,
      animTick: 0,
      speedBuffTimer: 0,
      attackBuffTimer: 0,
      armorBuffTimer: 0,
      palette: this.opponent.palette,
      headgear: this.opponent.accessory,
      bodyType: this.opponent.bodyType,
    };
  }

  private startLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.lastTs = performance.now();
    const step = (ts: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      if (!this.paused) {
        this.update(rawDt);
      }
      this.render();
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private update(rawDt: number): void {
    this.tick += 1;

    if (this.koFlash > 0) this.koFlash = Math.max(0, this.koFlash - rawDt * 2.2);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - rawDt);
      return;
    }

    const dt = this.slowMoTimer > 0 ? rawDt * 0.35 : rawDt;
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);

    if (this.roundPhase === 'intro') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0.45) {
        this.bannerText = 'TARUNG!';
      }
      if (this.phaseTimer <= 0) {
        this.roundPhase = 'fight';
        this.bannerText = '';
      }
      this.pushHud();
      return;
    }

    if (this.roundPhase === 'ko') {
      this.phaseTimer -= rawDt;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      this.updateGhostHp(rawDt);
      if (this.phaseTimer <= 0) {
        this.resolveRoundEnd();
      }
      this.pushHud();
      return;
    }

    if (this.roundPhase === 'done') {
      return;
    }

    // Active combat timer
    if (!this.attractMode) {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
      if (this.roundTimer <= 0) {
        const p1Pct = this.p1.hp / this.p1.maxHp;
        const p2Pct = this.p2.hp / this.p2.maxHp;
        this.triggerRoundKo(p1Pct >= p2Pct ? 'p1' : 'p2', 'WAKTU HABIS!');
        return;
      }
    }

    // Controls
    if (this.attractMode) {
      this.updateAi(this.p1, this.p2, dt, 0.95);
      this.updateAi(this.p2, this.p1, dt, 0.95);
      // Keep attract mode alive indefinitely
      if (this.p1.hp < 25) this.p1.hp = this.p1.maxHp;
      if (this.p2.hp < 25) this.p2.hp = this.p2.maxHp;
    } else {
      this.updatePlayerInput(dt);
      this.updateAi(this.p2, this.p1, dt, this.adaptive.skillRating);
    }

    this.updateFighter(this.p1, this.p2, dt);
    this.updateFighter(this.p2, this.p1, dt);

    // Keep fighters facing each other when not mid-attack
    if (this.p1.action === 'idle' || this.p1.action === 'walk' || this.p1.action === 'block') {
      this.p1.facing = this.p2.x >= this.p1.x ? 1 : -1;
    }
    if (this.p2.action === 'idle' || this.p2.action === 'walk' || this.p2.action === 'block') {
      this.p2.facing = this.p1.x >= this.p2.x ? 1 : -1;
    }

    // Prevent body overlap
    const dist = this.p2.x - this.p1.x;
    const minDist = 22;
    if (Math.abs(dist) < minDist && Math.abs(this.p1.y - this.p2.y) < 34) {
      const push = (minDist - Math.abs(dist)) * 0.5;
      const sign = dist >= 0 ? 1 : -1;
      this.p1.x = Math.max(24, Math.min(CANVAS_W - 24, this.p1.x - sign * push));
      this.p2.x = Math.max(24, Math.min(CANVAS_W - 24, this.p2.x + sign * push));
    }

    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterImages(dt);
    this.updateGhostHp(rawDt);

    // Check KO
    if (!this.attractMode) {
      if (this.p2.hp <= 0) {
        this.triggerRoundKo('p1', 'K.O.!');
      } else if (this.p1.hp <= 0) {
        this.triggerRoundKo('p2', 'K.O.!');
      }
    }

    this.pushHud();
  }

  private updatePlayerInput(dt: number): void {
    const f = this.p1;
    if (f.action === 'hit' || f.action === 'ko') return;

    if (this.input.jump && f.y >= GROUND_Y - 0.5 && (f.action === 'idle' || f.action === 'walk' || f.action === 'block')) {
      this.tryJump(f);
    }

    const busy = f.action !== 'idle' && f.action !== 'walk' && f.action !== 'block' && f.action !== 'jump';
    if (busy) return;

    if (this.input.block && f.y >= GROUND_Y - 0.5) {
      f.action = 'block';
      f.vx = 0;
      return;
    }

    const speedMult = f.speedBuffTimer > 0 ? 1.22 : 1;
    const moveSpeed = 122 * speedMult;
    if (this.input.left && !this.input.right) {
      f.vx = -moveSpeed;
      if (f.y >= GROUND_Y - 0.5) f.action = 'walk';
    } else if (this.input.right && !this.input.left) {
      f.vx = moveSpeed;
      if (f.y >= GROUND_Y - 0.5) f.action = 'walk';
    } else {
      f.vx = 0;
      if (f.y >= GROUND_Y - 0.5) f.action = 'idle';
    }
    void dt;
  }

  private updateAi(ai: FighterState, target: FighterState, dt: number, rating: number): void {
    if (ai.action === 'hit' || ai.action === 'ko') return;
    const busy = ai.action !== 'idle' && ai.action !== 'walk' && ai.action !== 'block' && ai.action !== 'jump';
    if (busy) return;

    this.aiDecisionTimer -= dt;
    const dx = target.x - ai.x;
    const absDx = Math.abs(dx);
    const dirToTarget: -1 | 1 = dx >= 0 ? 1 : -1;

    if (this.aiDecisionTimer <= 0) {
      const style = ai.isPlayer ? 'rushdown' : this.opponent.style;
      const baseInterval = Math.max(0.14, 0.36 / rating);
      this.aiDecisionTimer = baseInterval + Math.random() * 0.18;
      this.aiBlocking = false;

      // React to incoming player attack with adaptive block rate
      const targetAttacking =
        target.action === 'punch' ||
        target.action === 'kick' ||
        target.action === 'garuda' ||
        target.action === 'silat' ||
        target.action === 'skin-special';
      const blockChance = Math.min(0.68, 0.22 * rating);
      if (targetAttacking && absDx < 74 && Math.random() < blockChance) {
        this.aiBlocking = true;
        this.aiMoveDir = 0;
      } else if (absDx > 68) {
        // Approach or fire zoner projectile
        if ((style === 'zoner' || style === 'boss') && ai.energy >= 28 && Math.random() < 0.32 * rating) {
          this.tryAttack(ai, target, 'garuda');
          return;
        }
        this.aiMoveDir = dirToTarget;
      } else if (absDx < 52) {
        // Close range decision
        const agg = Math.min(0.88, 0.45 * rating);
        if (Math.random() < agg) {
          if (ai.energy >= 100 && Math.random() < 0.38) {
            this.tryAttack(ai, target, 'ulti');
            return;
          }
          const roll = Math.random();
          if (roll < 0.42) this.tryAttack(ai, target, 'punch');
          else if (roll < 0.74) this.tryAttack(ai, target, 'kick');
          else if (ai.energy >= 25 && roll < 0.9) this.tryAttack(ai, target, 'silat');
          else if (ai.energy >= 25) this.tryAttack(ai, target, 'garuda');
          return;
        } else {
          this.aiMoveDir = Math.random() < 0.5 ? (-dirToTarget as -1 | 1) : 0;
        }
      } else {
        this.aiMoveDir = dirToTarget;
        if (Math.random() < 0.14) this.tryJump(ai);
      }
    }

    if (this.aiBlocking && ai.y >= GROUND_Y - 0.5) {
      ai.action = 'block';
      ai.vx = 0;
      return;
    }

    const speed = 104 * (ai.isPlayer ? 1 : this.opponent.speed) * (0.85 + rating * 0.14);
    ai.vx = this.aiMoveDir * speed;
    if (ai.y >= GROUND_Y - 0.5) {
      ai.action = this.aiMoveDir === 0 ? 'idle' : 'walk';
    }
  }

  private tryJump(f: FighterState): void {
    if (f.y < GROUND_Y - 0.5) return;
    f.vy = -275;
    f.action = 'jump';
    audio.sfxJump();
    this.spawnDust(f.x, GROUND_Y, 5);
  }

  private tryAttack(
    attacker: FighterState,
    defender: FighterState,
    kind: 'punch' | 'kick' | 'garuda' | 'silat' | 'skin-special' | 'ulti'
  ): void {
    const busy = attacker.action !== 'idle' && attacker.action !== 'walk' && attacker.action !== 'block' && attacker.action !== 'jump';
    if (busy) return;

    // Energy requirements
    if (kind === 'garuda' || kind === 'silat') {
      if (attacker.energy < 25) {
        if (attacker.isPlayer) this.spawnText(attacker.x, attacker.y - 52, 'EN KURANG!', '#ff6b6b');
        return;
      }
      attacker.energy -= 25;
    } else if (kind === 'skin-special') {
      if (attacker.energy < 35) {
        if (attacker.isPlayer) this.spawnText(attacker.x, attacker.y - 52, 'BUTUH 35 EN!', '#ffc93c');
        return;
      }
      attacker.energy -= 35;
    } else if (kind === 'ulti') {
      if (attacker.energy < 100) {
        if (attacker.isPlayer) this.spawnText(attacker.x, attacker.y - 52, 'EN BELUM PENUH!', '#ffc93c');
        return;
      }
      attacker.energy = 0;
    }

    attacker.facing = defender.x >= attacker.x ? 1 : -1;
    attacker.action = kind;
    attacker.attackHitDone = false;
    attacker.vx = 0;

    switch (kind) {
      case 'punch':
        attacker.actionDuration = 0.24;
        attacker.vx = attacker.facing * 42;
        audio.sfxPunch();
        break;
      case 'kick':
        attacker.actionDuration = 0.32;
        attacker.vx = attacker.facing * 56;
        audio.sfxKick();
        break;
      case 'garuda':
        attacker.actionDuration = 0.38;
        audio.sfxSpecial();
        this.spawnProjectile({
          fromPlayer: attacker.isPlayer,
          x: attacker.x + attacker.facing * 22,
          y: attacker.y - 26,
          vx: attacker.facing * 240,
          vy: 0,
          w: 22,
          h: 16,
          damage: 13,
          color: attacker.palette.aura,
          coreColor: attacker.palette.auraCore,
          kind: attacker.isPlayer ? 'wave' : 'enemy-orb',
          life: 1.4,
          maxLife: 1.4,
          hitsRemaining: 1,
        });
        this.spawnText(attacker.x, attacker.y - 54, 'GARUDA!', '#ffc93c');
        break;
      case 'silat':
        attacker.actionDuration = 0.34;
        attacker.vx = attacker.facing * 185;
        audio.sfxSpecial();
        this.spawnAfterImage(attacker);
        this.spawnText(attacker.x, attacker.y - 54, 'SILAT!', '#36f5ff');
        break;
      case 'skin-special':
        attacker.actionDuration = 0.42;
        audio.sfxSpecial();
        this.executeSkinSpecial(attacker, defender);
        break;
      case 'ulti':
        attacker.actionDuration = 0.58;
        attacker.invulnTimer = 0.55;
        this.hitstop = 0.12;
        this.koFlash = 0.35;
        this.triggerShake(0.28, 5);
        audio.sfxUlti();
        this.spawnText(attacker.x, attacker.y - 58, 'ULTI NUSANTARA!', '#ffc93c', true);
        this.spawnProjectile({
          fromPlayer: attacker.isPlayer,
          x: attacker.x + attacker.facing * 26,
          y: attacker.y - 28,
          vx: attacker.facing * 275,
          vy: 0,
          w: 38,
          h: 32,
          damage: 28,
          color: '#c8102e',
          coreColor: '#ffc93c',
          kind: 'ulti-wave',
          life: 1.6,
          maxLife: 1.6,
          hitsRemaining: 2,
        });
        break;
    }
    attacker.actionTimer = attacker.actionDuration;
  }

  private executeSkinSpecial(attacker: FighterState, defender: FighterState): void {
    const jType = attacker.jurusType ?? 'wave';
    const label = attacker.isPlayer ? this.skin.jurusName.toUpperCase() : 'JURUS KHUSUS!';
    this.spawnText(attacker.x, attacker.y - 56, label, attacker.palette.auraCore);

    if (jType === 'dash-slash' || jType === 'meteor') {
      attacker.vx = attacker.facing * 250;
      if (jType === 'meteor') attacker.vy = -120;
      this.spawnAfterImage(attacker);
      return;
    }

    if (jType === 'lightning') {
      this.spawnProjectile({
        fromPlayer: attacker.isPlayer,
        x: defender.x,
        y: GROUND_Y - 40,
        vx: 0,
        vy: 0,
        w: 24,
        h: 140,
        damage: 19,
        color: attacker.palette.aura,
        coreColor: attacker.palette.auraCore,
        kind: 'lightning',
        life: 0.32,
        maxLife: 0.32,
        hitsRemaining: 1,
      });
      this.triggerShake(0.18, 4);
      return;
    }

    if (jType === 'beam' || jType === 'laser') {
      this.spawnProjectile({
        fromPlayer: attacker.isPlayer,
        x: attacker.x + attacker.facing * 75,
        y: attacker.y - 26,
        vx: attacker.facing * 120,
        vy: 0,
        w: 110,
        h: 12,
        damage: 18,
        color: attacker.palette.aura,
        coreColor: attacker.palette.auraCore,
        kind: 'beam',
        life: 0.28,
        maxLife: 0.28,
        hitsRemaining: 1,
      });
      return;
    }

    if (jType === 'shadow') {
      for (let i = 0; i < 2; i++) {
        this.spawnProjectile({
          fromPlayer: attacker.isPlayer,
          x: attacker.x + attacker.facing * (18 + i * 26),
          y: attacker.y - 24,
          vx: attacker.facing * 230,
          vy: 0,
          w: 18,
          h: 26,
          damage: 11,
          color: attacker.palette.aura,
          coreColor: attacker.palette.auraCore,
          kind: 'shadow',
          life: 1.1,
          maxLife: 1.1,
          hitsRemaining: 1,
        });
      }
      return;
    }

    // Default wave / tidal
    this.spawnProjectile({
      fromPlayer: attacker.isPlayer,
      x: attacker.x + attacker.facing * 24,
      y: attacker.y - 24,
      vx: attacker.facing * 225,
      vy: 0,
      w: 28,
      h: 22,
      damage: 18,
      color: attacker.palette.aura,
      coreColor: attacker.palette.auraCore,
      kind: jType === 'tidal' ? 'tidal' : 'wave',
      life: 1.4,
      maxLife: 1.4,
      hitsRemaining: 1,
    });
  }

  private updateFighter(f: FighterState, foe: FighterState, dt: number): void {
    f.animTick += 1;
    if (f.invulnTimer > 0) f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - dt);
    if (f.speedBuffTimer > 0) f.speedBuffTimer = Math.max(0, f.speedBuffTimer - dt);
    if (f.attackBuffTimer > 0) f.attackBuffTimer = Math.max(0, f.attackBuffTimer - dt);
    if (f.armorBuffTimer > 0) f.armorBuffTimer = Math.max(0, f.armorBuffTimer - dt);

    if (f.comboResetTimer > 0) {
      f.comboResetTimer -= dt;
      if (f.comboResetTimer <= 0) f.comboCount = 0;
    }

    // Passive slight energy trickle during active fight
    f.energy = Math.min(100, f.energy + dt * 2.4);

    // Physics
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y < GROUND_Y) {
      f.vy += 760 * dt;
    }
    if (f.y >= GROUND_Y) {
      if (f.vy > 80) this.spawnDust(f.x, GROUND_Y, 4);
      f.y = GROUND_Y;
      f.vy = 0;
      if (f.action === 'jump') f.action = 'idle';
    }
    f.x = Math.max(22, Math.min(CANVAS_W - 22, f.x));

    // Action timer & melee hit checks
    if (f.actionTimer > 0) {
      f.actionTimer -= dt;
      const progress = 1 - f.actionTimer / Math.max(0.01, f.actionDuration);

      if ((f.action === 'silat' || f.action === 'skin-special') && this.tick % 3 === 0) {
        this.spawnAfterImage(f);
      }

      // Melee hitbox active window
      const isMelee =
        f.action === 'punch' ||
        f.action === 'kick' ||
        f.action === 'silat' ||
        (f.action === 'skin-special' && (f.jurusType === 'dash-slash' || f.jurusType === 'meteor'));

      if (isMelee && !f.attackHitDone && progress >= 0.25 && progress <= 0.78) {
        const reach = f.action === 'punch' ? 42 : f.action === 'kick' ? 48 : 56;
        const inFront = (foe.x - f.x) * f.facing > -6;
        const dist = Math.abs(foe.x - f.x);
        const yDist = Math.abs(foe.y - f.y);
        if (inFront && dist <= reach && yDist <= 38) {
          f.attackHitDone = true;
          const baseDmg =
            f.action === 'punch' ? 7 :
            f.action === 'kick' ? 11 :
            f.action === 'silat' ? 15 : 18;
          this.applyHit(f, foe, baseDmg, f.action !== 'punch');
        }
      }

      if (f.actionTimer <= 0) {
        if (f.action !== 'ko') {
          f.action = f.y < GROUND_Y ? 'jump' : 'idle';
          f.vx = 0;
        }
      }
    }
  }

  private applyHit(attacker: FighterState, defender: FighterState, baseDamage: number, heavy: boolean): void {
    if (defender.invulnTimer > 0 || defender.action === 'ko') return;

    const powerScale = attacker.isPlayer
      ? (attacker.attackBuffTimer > 0 ? 1.25 : 1)
      : this.opponent.power * (0.85 + this.adaptive.skillRating * 0.14);

    let dmg = Math.round(baseDamage * powerScale);
    const blocked = defender.action === 'block' && defender.facing !== attacker.facing;

    if (blocked) {
      dmg = Math.max(1, Math.round(dmg * 0.2));
      defender.hp = Math.max(1, defender.hp - dmg);
      defender.energy = Math.min(100, defender.energy + 12);
      defender.vx = attacker.facing * 55;
      defender.blockCount += 1;
      audio.sfxBlock();
      this.spawnSparks((attacker.x + defender.x) / 2, defender.y - 26, '#36f5ff', 6);
      this.spawnText(defender.x, defender.y - 50, 'TANGKIS!', '#36f5ff');

      // Auto-trigger Tangkisan Baja buff on 3 player blocks!
      if (defender.isPlayer && defender.blockCount >= 3 && defender.armorBuffTimer <= 0) {
        defender.blockCount = 0;
        defender.armorBuffTimer = 7.5;
        audio.sfxBuff();
        this.callbacks.onBuffToast('TANGKISAN BAJA', 'Pertahanan aktif (-35% DMG selama 7 dtk)');
      }
      return;
    }

    if (defender.armorBuffTimer > 0) {
      dmg = Math.max(1, Math.round(dmg * 0.65));
    }

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.action = 'hit';
    defender.actionDuration = heavy ? 0.3 : 0.2;
    defender.actionTimer = defender.actionDuration;
    defender.flashTimer = 0.24;
    defender.vx = attacker.facing * (heavy ? 135 : 85);
    if (heavy) defender.vy = -85;

    attacker.energy = Math.min(100, attacker.energy + (heavy ? 14 : 9));
    defender.energy = Math.min(100, defender.energy + 7);

    // Combo tracking
    attacker.comboCount += 1;
    attacker.comboResetTimer = 2.0;
    if (attacker.isPlayer) {
      this.totalDamageDealt += dmg;
      if (attacker.comboCount > this.maxCombo) this.maxCombo = attacker.comboCount;

      // Auto-triggering mid-match buffs (zero pop-up modals!)
      if (attacker.comboCount === 3 && attacker.speedBuffTimer <= 0) {
        attacker.speedBuffTimer = 7.0;
        audio.sfxBuff();
        this.callbacks.onBuffToast('ANGIN SILAT', 'Kecepatan gerak +22% selama 7 dtk!');
      } else if (attacker.comboCount === 5 && attacker.attackBuffTimer <= 0) {
        attacker.attackBuffTimer = 7.0;
        audio.sfxBuff();
        this.callbacks.onBuffToast('SEMANGAT GARUDA', 'Serangan +25% selama 7 dtk!');
      }
    }

    this.hitstop = heavy ? 0.065 : 0.035;
    this.triggerShake(heavy ? 0.18 : 0.09, heavy ? 4.5 : 2.2);
    this.spawnSparks(defender.x - attacker.facing * 6, defender.y - 26, heavy ? '#ffc93c' : '#fff4dc', heavy ? 12 : 7);

    if (attacker.comboCount >= 2) {
      this.spawnText(defender.x, defender.y - 54, `${attacker.comboCount} HIT!`, '#ffc93c', attacker.comboCount >= 4);
    } else {
      this.spawnText(defender.x, defender.y - 48, `-${dmg}`, '#ff595e');
    }
  }

  private triggerRoundKo(winner: 'p1' | 'p2', label: string): void {
    this.roundPhase = 'ko';
    this.phaseTimer = 1.9;
    this.bannerText = label;
    this.slowMoTimer = 0.9;
    this.koFlash = 0.6;
    this.triggerShake(0.35, 6);
    audio.sfxKo();

    if (winner === 'p1') {
      this.p1Rounds += 1;
      this.p2.action = 'ko';
      this.p2.vx = 0;
      this.p1.action = 'victory';
      this.p1.vx = 0;
    } else {
      this.p2Rounds += 1;
      this.p1.action = 'ko';
      this.p1.vx = 0;
      this.p2.action = 'victory';
      this.p2.vx = 0;
    }
    this.pushHud(true);
  }

  private resolveRoundEnd(): void {
    if (this.mode === 'survival') {
      if (this.p1.hp <= 0) {
        this.finishMatch(false);
        return;
      }
      // Advance to next survival wave
      const nextOpponent = this.callbacks.onSurvivalNextWave?.(this.survivalWave) ?? null;
      if (!nextOpponent) {
        this.finishMatch(true);
        return;
      }
      this.survivalWave += 1;
      this.opponent = nextOpponent;
      const carryHp = Math.min(100, Math.round(this.p1.hp + 35));
      const carryEn = Math.min(100, this.p1.energy + 20);
      this.setupRound();
      this.p1.hp = carryHp;
      this.p1.ghostHp = carryHp;
      this.p1.energy = carryEn;
      audio.sfxBell();
      this.pushHud(true);
      return;
    }

    // Standard Best-of-3 Arena match
    if (this.p1Rounds >= 2) {
      this.finishMatch(true);
    } else if (this.p2Rounds >= 2) {
      this.finishMatch(false);
    } else {
      this.roundNumber += 1;
      this.setupRound();
      audio.sfxBell();
      this.pushHud(true);
    }
  }

  private finishMatch(won: boolean): void {
    this.roundPhase = 'done';
    if (won) audio.sfxVictory();
    this.callbacks.onMatchEnd({
      won,
      playerRounds: this.p1Rounds,
      enemyRounds: this.p2Rounds,
      maxCombo: this.maxCombo,
      damageDealt: this.totalDamageDealt,
      hpRatioRemaining: Math.max(0, this.p1.hp / this.p1.maxHp),
      survivalWave: this.survivalWave,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      const attacker = p.fromPlayer ? this.p1 : this.p2;
      const defender = p.fromPlayer ? this.p2 : this.p1;
      const hitX = Math.abs(p.x - defender.x) < p.w / 2 + 12;
      const hitY = Math.abs(p.y - (defender.y - 24)) < p.h / 2 + 22;

      if (hitX && hitY && p.hitsRemaining > 0) {
        p.hitsRemaining -= 1;
        this.applyHit(attacker, defender, p.damage, true);
        if (p.hitsRemaining <= 0 && p.kind !== 'lightning' && p.kind !== 'beam') {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.life <= 0 || p.x < -80 || p.x > CANVAS_W + 80) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private updateAfterImages(dt: number): void {
    for (let i = this.afterImages.length - 1; i >= 0; i--) {
      this.afterImages[i].life -= dt;
      if (this.afterImages[i].life <= 0) this.afterImages.splice(i, 1);
    }
  }

  private updateGhostHp(dt: number): void {
    if (this.p1.ghostHp > this.p1.hp) {
      this.p1.ghostHp = Math.max(this.p1.hp, this.p1.ghostHp - dt * 38);
    } else {
      this.p1.ghostHp = this.p1.hp;
    }
    if (this.p2.ghostHp > this.p2.hp) {
      this.p2.ghostHp = Math.max(this.p2.hp, this.p2.ghostHp - dt * 38);
    } else {
      this.p2.ghostHp = this.p2.hp;
    }
  }

  private spawnProjectile(p: Omit<Projectile, 'id'>): void {
    this.projectiles.push({ ...p, id: this.nextProjId++ });
  }

  private spawnSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 115;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: Math.random() < 0.5 ? 2 : 3,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
        gravity: 220,
      });
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 45,
        vy: -15 - Math.random() * 25,
        size: 3,
        color: '#d9c7b8',
        life: 0.28,
        maxLife: 0.28,
        gravity: 40,
      });
    }
  }

  private spawnText(x: number, y: number, text: string, color: string, big = false): void {
    let adjustedY = y;
    for (const existing of this.floatingTexts) {
      if (Math.abs(existing.x - x) < 44 && Math.abs(existing.y - adjustedY) < 12) {
        adjustedY -= 12;
      }
    }
    this.floatingTexts.push({
      x,
      y: adjustedY,
      vy: -24,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
      big,
    });
  }

  private spawnAfterImage(f: FighterState): void {
    this.afterImages.push({
      x: f.x,
      y: f.y,
      facing: f.facing,
      action: f.action,
      color: f.palette.aura,
      life: 0.22,
      maxLife: 0.22,
      bodyType: f.bodyType,
    });
  }

  private triggerShake(duration: number, mag: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private pushHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 48) return;
    this.lastHudPush = now;

    let activeBuff = '';
    if (this.p1.attackBuffTimer > 0) activeBuff = 'SEMANGAT GARUDA';
    else if (this.p1.speedBuffTimer > 0) activeBuff = 'ANGIN SILAT';
    else if (this.p1.armorBuffTimer > 0) activeBuff = 'TANGKISAN BAJA';

    this.callbacks.onHudUpdate({
      p1Name: this.p1.name,
      p2Name: this.p2.name,
      p2Title: this.opponent.title,
      p1Hp: this.p1.hp,
      p1MaxHp: this.p1.maxHp,
      p1GhostHp: this.p1.ghostHp,
      p1Energy: this.p1.energy,
      p2Hp: this.p2.hp,
      p2MaxHp: this.p2.maxHp,
      p2GhostHp: this.p2.ghostHp,
      p2Energy: this.p2.energy,
      p1Rounds: this.p1Rounds,
      p2Rounds: this.p2Rounds,
      timer: Math.ceil(this.roundTimer),
      roundNumber: this.roundNumber,
      comboCount: this.p1.comboCount,
      bannerText: this.bannerText,
      survivalWave: this.survivalWave,
      mode: this.mode,
      jurusName: this.skin.jurusName,
      activeBuff,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeTimer > 0) {
      const sx = Math.round((Math.random() - 0.5) * this.shakeMag * 2);
      const sy = Math.round((Math.random() - 0.5) * this.shakeMag * 2);
      ctx.translate(sx, sy);
    }

    drawArena(ctx, this.arena, this.tick);
    drawAfterImages(ctx, this.afterImages);
    drawFighter(ctx, this.p1, this.tick);
    drawFighter(ctx, this.p2, this.tick);
    drawProjectiles(ctx, this.projectiles, this.tick);
    drawParticles(ctx, this.particles);
    drawFloatingTexts(ctx, this.floatingTexts);
    drawKoFlash(ctx, this.koFlash);

    ctx.restore();
  }
}
