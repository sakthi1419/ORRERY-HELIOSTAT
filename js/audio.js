export class AudioDirector {
  constructor({ musicVolume = 0.35, sfxVolume = 0.65 } = {}) {
    this.musicVolume = musicVolume;
    this.sfxVolume = sfxVolume;
    this.context = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.musicTimer = null;
    this.musicNodes = [];
    this.musicActive = false;
  }

  _ensureContext() {
    if (this.context) return this.context;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      throw new Error("Web Audio is not supported by this browser.");
    }

    this.context = new AudioContextClass();
    this.musicBus = this.context.createGain();
    this.sfxBus = this.context.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.sfxBus.gain.value = this.sfxVolume;
    this.musicBus.connect(this.context.destination);
    this.sfxBus.connect(this.context.destination);
    return this.context;
  }

  setMusicVolume(value) {
    this.musicVolume = Math.max(0, Math.min(1, value));
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicVolume, this.context.currentTime, 0.04);
  }

  setSfxVolume(value) {
    this.sfxVolume = Math.max(0, Math.min(1, value));
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.context.currentTime, 0.04);
  }

  async startMusic() {
    const context = this._ensureContext();
    await context.resume();
    if (this.musicActive) return;
    this.musicActive = true;

    this._startDrone(110, "sine", 0.026);
    this._startDrone(164.81, "triangle", 0.013);
    const notes = [329.63, 392, 493.88, 392, 293.66, 392];
    let noteIndex = 0;
    this.musicTimer = window.setInterval(() => {
      this._playTone(notes[noteIndex % notes.length], 2.2, this.musicBus, "sine", 0.025);
      noteIndex++;
    }, 2400);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    for (const node of this.musicNodes) {
      node.stop();
      node.disconnect();
    }
    this.musicNodes = [];
    this.musicActive = false;
  }

  _startDrone(frequency, type, volume) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.value = volume;
    oscillator.connect(gain);
    gain.connect(this.musicBus);
    oscillator.start();
    this.musicNodes.push(oscillator);
  }

  _playTone(frequency, duration, bus, type, volume, delay = 0) {
    if (!this.context || !bus || bus.gain.value === 0) return;
    const startAt = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(volume, startAt + 0.04);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(envelope);
    envelope.connect(bus);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
  }

  _playSfx(frequency, duration, type = "triangle", volume = 0.12, delay = 0) {
    if (this.sfxVolume <= 0) return;
    this._ensureContext();
    this._playTone(frequency, duration, this.sfxBus, type, volume, delay);
  }

  playStart() {
    [392, 523.25, 659.25].forEach((note, i) => this._playSfx(note, 0.35, "sine", 0.09, i * 0.12));
  }

  playMirror() {
    this._playSfx(660, 0.08, "triangle", 0.08);
  }

  playCharge() {
    [523.25, 659.25, 783.99].forEach((note, i) => this._playSfx(note, 0.45, "sine", 0.1, i * 0.1));
  }

  playHazard() {
    this._playSfx(150, 0.32, "sawtooth", 0.1);
  }

  playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => this._playSfx(note, 0.7, "sine", 0.11, i * 0.15));
  }

  playFailure() {
    [220, 196, 146.83].forEach((note, i) => this._playSfx(note, 0.5, "triangle", 0.1, i * 0.18));
  }
}
