/**
 * @vitest-environment happy-dom
 */
import { expect, it, vi } from "vitest";
import { setChannelLevel, toggleGlobalMute, initAudioFromSave, syncBgmForPhase, unlockAudio } from "../../src/game/audio.js";
import { el } from "../../src/game/dom.js";

it("pauses queued audio and its scheduler while hidden, then resumes without changing preferences", async () => {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), delayTime: param(),
    connect: vi.fn(), start: vi.fn(), stop: vi.fn(),
  });
  const master = node();
  const music = node();
  const context = {
    state: "running",
    currentTime: 1,
    destination: node(),
    createGain: vi.fn(node).mockReturnValueOnce(master).mockReturnValueOnce(music),
    createBiquadFilter: vi.fn(node),
    createDelay: vi.fn(node),
    createOscillator: vi.fn(node),
    suspend: vi.fn(async () => { context.state = "suspended"; }),
    resume: vi.fn(async () => { context.state = "running"; }),
  };
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const setHidden = (value: boolean) => {
    hidden.mockReturnValue(value);
    document.dispatchEvent(new Event("visibilitychange"));
  };
  vi.stubGlobal("AudioContext", class { constructor() { return context; } });
  vi.useFakeTimers();
  try {
    initAudioFromSave({ musicLevel: "low" });
    syncBgmForPhase("combat");
    expect(await unlockAudio()).toBe(true);
    expect(context.createOscillator).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    const volume = music.gain.value;
    expect(volume).toBeGreaterThan(0);
    const notes = context.createOscillator.mock.calls.length;

    setHidden(true);
    expect(master.gain.value).toBe(0);
    expect(context.state).toBe("suspended");
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(context.createOscillator).toHaveBeenCalledTimes(notes);

    setHidden(false);
    await Promise.resolve();
    expect(context.state).toBe("running");
    expect(master.gain.value).toBe(1);
    expect(music.gain.value).toBe(volume);
    expect(document.querySelector<HTMLInputElement>('input[name="game-music"]:checked')?.value).toBe("low");
    expect(vi.getTimerCount()).toBe(1);

    window.dispatchEvent(new Event("pagehide"));
    expect(context.state).toBe("suspended");
    expect(vi.getTimerCount()).toBe(0);
    window.dispatchEvent(new Event("pageshow"));
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(1);

    toggleGlobalMute();
    expect(document.querySelector<HTMLInputElement>('input[name="game-music"]:checked')?.value).toBe("off");
    expect(master.gain.value).toBe(0);
    toggleGlobalMute();
    expect(music.gain.value).toBe(volume);
    expect(document.querySelector<HTMLInputElement>('input[name="game-music"]:checked')?.value).toBe("low");
    setChannelLevel("music", "off");
    setHidden(true);
    setHidden(false);
    await Promise.resolve();
    expect(music.gain.value).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    hidden.mockRestore();
  }
});
