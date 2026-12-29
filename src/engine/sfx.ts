/**
 * 轻量级 Web Audio API 工业风合成音效引擎（零外部音频文件依赖）
 */
class FabSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** 点击洁净室槽位 */
  public playSelect(): void {
    this.tone(620, 0.06, 'sine', 0.045);
  }

  /** 摆放机台 / 机械液压落锁音 */
  public playPlaceTool(): void {
    this.tone(180, 0.11, 'triangle', 0.09, 0);
    this.tone(520, 0.09, 'sine', 0.06, 0.06);
    this.tone(780, 0.12, 'sine', 0.05, 0.11);
  }

  /** 扩建洁净室 / 工艺立项 */
  public playBuildMajor(): void {
    this.tone(260, 0.14, 'triangle', 0.08, 0);
    this.tone(390, 0.14, 'triangle', 0.07, 0.08);
    this.tone(520, 0.2, 'sine', 0.07, 0.16);
  }

  /** 推进月份（根据盈利/亏损播放不同反馈） */
  public playStepMonth(profitable: boolean): void {
    if (profitable) {
      this.tone(440, 0.09, 'sine', 0.05, 0);
      this.tone(660, 0.14, 'sine', 0.05, 0.07);
    } else {
      this.tone(330, 0.09, 'sine', 0.045, 0);
      this.tone(277, 0.14, 'triangle', 0.045, 0.07);
    }
  }

  /** 客户签约 / 补贴到账 */
  public playDealSuccess(): void {
    this.tone(523.25, 0.09, 'sine', 0.06, 0);
    this.tone(659.25, 0.09, 'sine', 0.06, 0.07);
    this.tone(783.99, 0.18, 'sine', 0.06, 0.14);
  }

  /** 突发危机事件中控室警报 */
  public playAlert(): void {
    this.tone(740, 0.12, 'sawtooth', 0.035, 0);
    this.tone(587, 0.16, 'sawtooth', 0.035, 0.15);
  }
}

export const fabSfx = new FabSoundEngine();
