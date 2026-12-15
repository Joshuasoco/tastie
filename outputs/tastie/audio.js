// [delay ms, pitch Hz, length ms] per note. Exported for pages that draw the cues; the package entry does not re-export it.
export const toastCues = {
  loading: { wave: "sine", notes: [[0, 440, 85], [72, 523, 115]] },
  success: { wave: "sine", notes: [[0, 523, 115], [65, 659, 135], [123, 784, 180]] },
  error: { wave: "triangle", notes: [[0, 294, 115], [92, 196, 175]] },
  // Up a minor third and back: a "heads up" that neither resolves like success nor falls like error.
  warning: { wave: "triangle", notes: [[0, 587, 85], [104, 698, 85], [208, 587, 150]] },
  delete: { wave: "sine", notes: [[0, 320, 60], [49, 185, 125]] },
  restored: { wave: "sine", notes: [[0, 392, 100], [79, 587, 125], [168, 740, 165]] },
  message: { wave: "sine", notes: [[0, 880, 90], [96, 1175, 170]] },
  retry: { wave: "triangle", notes: [[0, 330, 65], [77, 440, 70], [158, 587, 105]] },
};

export function createToastAudio(cues = toastCues) {
  let context;
  let current;
  let generation = 0;

  function stop() {
    generation++;
    if (current) {
      current.gain.setTargetAtTime(0, context.currentTime, .012);
      current = undefined;
    }
  }

  async function play(name, volume = 1) {
    stop();
    const request = generation;
    const cue = cues[name];
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || !cue) return;

    try {
      context ??= new Audio();
      if (context.state !== "running") await context.resume();
      if (request !== generation || context.state !== "running") return;

      const mix = context.createGain();
      mix.gain.value = .26 * (Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1);
      mix.connect(context.destination);
      current = mix;
      const start = context.currentTime + .006;
      let notesLeft = cue.notes.length;

      for (const [delay, pitch, length] of cue.notes) {
        const tone = context.createOscillator();
        const envelope = context.createGain();
        const onset = start + delay / 1000;
        const end = onset + length / 1000;

        tone.type = cue.wave;
        tone.frequency.value = pitch;
        tone.detune.value = 100; // One semitone, in cents.
        envelope.gain.setValueAtTime(.001, onset);
        envelope.gain.exponentialRampToValueAtTime(.23, onset + .012);
        envelope.gain.exponentialRampToValueAtTime(.001, end);
        tone.connect(envelope);
        envelope.connect(mix);
        tone.onended = () => {
          tone.disconnect();
          envelope.disconnect();
          if (--notesLeft === 0) {
            mix.disconnect();
            if (current === mix) current = undefined;
          }
        };
        tone.start(onset);
        tone.stop(end);
      }
    } catch {
      // Audio can be unavailable even when the browser exposes the API.
    }
  }

  function close() {
    stop();
    if (context && context.state !== "closed") void context.close().catch(() => {});
  }

  return { play, stop, close };
}
