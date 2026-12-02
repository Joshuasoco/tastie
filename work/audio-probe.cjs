function installAudioProbe() {
  window.toastNotes = [];
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const create = Audio.prototype.createOscillator;
  Audio.prototype.createOscillator = function () {
    const tone = create.call(this);
    const start = tone.start;
    tone.start = function (...args) {
      window.toastNotes.push([this.frequency.value, this.type, this.detune.value, this.context.state]);
      return start.apply(this, args);
    };
    return tone;
  };
}

async function expectNotes(page, tones) {
  await page.waitForFunction(count => window.toastNotes.length >= count, tones.length);
  require("node:assert/strict").deepEqual(
    await page.evaluate(() => window.toastNotes.splice(0)),
    tones.map(([frequency, wave]) => [frequency, wave, 100, "running"]),
  );
}

module.exports = { installAudioProbe, expectNotes };
