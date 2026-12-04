/**
 * ============================================================================
 * SISTEMA JIP 2027 — MOTOR SONORO NATIVO (WEB AUDIO API)
 * ============================================================================
 * Efeitos sonoros leves sem arquivos externos para Painel do Árbitro e Telão.
 */
(function (window) {
  'use strict';

  let ctx = null;

  function getCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, startOffset, duration, type = 'sine', gainVal = 0.22) {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + startOffset;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const JIPAudio = {
    unlock() {
      getCtx();
    },

    goal() {
      // Fanfarra vibrante de Gol / Cesta +3
      playTone(523.25, 0.0, 0.16, 'triangle', 0.28);
      playTone(659.25, 0.12, 0.16, 'triangle', 0.28);
      playTone(783.99, 0.24, 0.22, 'triangle', 0.30);
      playTone(1046.5, 0.40, 0.45, 'sawtooth', 0.20);
    },

    point() {
      // Cesta / Ponto rápido
      playTone(587.33, 0.0, 0.12, 'triangle', 0.22);
      playTone(880.0, 0.1, 0.22, 'triangle', 0.24);
    },

    yellowCard() {
      // Apito curto + alerta médio
      playTone(2200, 0.0, 0.14, 'sine', 0.18);
      playTone(440, 0.18, 0.25, 'square', 0.16);
    },

    redCard() {
      // Apito duplo + alerta grave
      playTone(2400, 0.0, 0.15, 'sine', 0.22);
      playTone(2400, 0.18, 0.2, 'sine', 0.22);
      playTone(220, 0.42, 0.45, 'sawtooth', 0.22);
    },

    blueCard() {
      // Alerta exclusivo Cartão Azul Handebol (2 min)
      playTone(660, 0.0, 0.14, 'square', 0.18);
      playTone(493.88, 0.15, 0.14, 'square', 0.18);
      playTone(660, 0.30, 0.28, 'square', 0.18);
    },

    whistle() {
      // Apito de início / troca obrigatória / fim de tempo
      playTone(2650, 0.0, 0.35, 'sine', 0.22);
      playTone(2720, 0.05, 0.30, 'triangle', 0.12);
    },

    buzzer() {
      // Sirene de encerramento de período/partida
      playTone(195, 0.0, 0.85, 'sawtooth', 0.25);
      playTone(202, 0.0, 0.85, 'square', 0.15);
    }
  };

  window.JIPAudio = JIPAudio;
})(window);
