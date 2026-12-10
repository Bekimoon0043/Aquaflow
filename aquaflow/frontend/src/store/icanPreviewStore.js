import { create } from "zustand";
import { createICANPreviewPlan } from "../hardware/icanPatternPreview";

// Deliberately independent of showStore, WebSocket, and hardware API clients.
const now = () => performance.now();
const positionAt = (state, timestamp) => state.playback === "playing"
  ? Math.min(state.plan.duration, state.anchorPosition + (timestamp - state.anchorTime) / 1000)
  : state.position;

// Leaving an audition: the show comes back exactly as it was held.
const released = state => state.held ? { ...state.held, playback: state.held.plan ? "paused" : "stopped", held: null } : {};

export const useICANPreviewStore = create((set, get) => ({
  // While a look is tried on the fountain the show waits here: { active, plan, position, audioFile, editPanel }.
  held: null,
  active: false, plan: null, position: 0, playback: "stopped", anchorTime: 0, anchorPosition: 0,
  audioFile: null,
  editPanel: "patterns", siteEditorRequested: false,
  editorDraft: null, editorRepeat: 1,
  programmerDraft: null,
  arrayBuilderDraft: null, siteShowSettings: null,
  sectionBuilderDraft: null,
  choreographyDraft: null,
  rememberProgrammer: programmerDraft => set({ programmerDraft }),
  rememberDraft: (editorDraft, editorRepeat) => set({ editorDraft, editorRepeat }),
  load: (pattern, repeat, audioFile = null, editPanel = "patterns") => {
    const plan = createICANPreviewPlan(pattern, repeat);
    set({ active: true, plan, position: 0, playback: "paused", audioFile, editPanel, held: null });
  },
  // Try a look in the 3D view: it loops, without the song, until endAudition() or any
  // transport action. Refused while the show plays. Preview only, like everything here.
  // `keep`: the same pattern with a small change goes on from where it is.
  audition: (pattern, { keep = false } = {}) => {
    const state = get();
    if (!state.held && state.playback === "playing") return false;
    const plan = createICANPreviewPlan(pattern, 1);
    const held = state.held || { active: state.active, plan: state.plan, position: state.position, audioFile: state.audioFile, editPanel: state.editPanel };
    const position = keep && state.held ? positionAt(state, now()) % plan.duration : 0;
    set({ held, active: true, plan, position, playback: "playing", anchorPosition: position, anchorTime: now(), audioFile: null });
    return true;
  },
  endAudition: () => { if (get().held) set(released(get())); },
  // Replace an editable show preview without throwing the playhead back to zero.
  // The embedded 3D arrangement timeline uses this after a pattern move/resize so
  // the water renderer follows the same document the operator is editing.
  replace: (pattern, repeat = 1, audioFile = null, editPanel = "show_programmer") => {
    const previous = get();
    const plan = createICANPreviewPlan(pattern, repeat);
    // The show was edited while a look is tried: update the waiting show, keep the look on.
    if (previous.held) {
      set({ held: { active: true, plan, position: Math.max(0, Math.min(plan.duration, Number(previous.held.position) || 0)),
        audioFile: audioFile ?? previous.held.audioFile, editPanel } });
      return;
    }
    // While playing, carry the live clock position (not the last ticked value) so an
    // edit never nudges the playhead backwards (AF-NEXT-004).
    const live = previous.playback === "playing" && previous.plan ? positionAt(previous, now()) : previous.position;
    const position = Math.max(0, Math.min(plan.duration, Number(live) || 0));
    set({
      active: true,
      plan,
      position,
      playback: previous.playback === "playing" && position < plan.duration ? "playing" : "paused",
      anchorPosition: position,
      anchorTime: now(),
      audioFile: audioFile ?? previous.audioFile,
      editPanel,
    });
  },
  openSiteEditor: pattern => set({ editorDraft: pattern, editorRepeat: 1, siteEditorRequested: true }),
  play: () => {
    get().endAudition();
    const state = get();
    if (!state.active || !state.plan) return;
    const position = state.position >= state.plan.duration ? 0 : state.position;
    set({ position, playback: "playing", anchorPosition: position, anchorTime: now() });
  },
  pause: () => {
    if (get().held) { get().endAudition(); return; }
    const state = get();
    if (state.active) set({ position: positionAt(state, now()), playback: "paused" });
  },
  stop: () => set({ ...released(get()), position: 0, playback: "stopped" }),
  seek: (value) => {
    get().endAudition();
    const state = get();
    if (!state.plan) return;
    const position = Math.max(0, Math.min(state.plan.duration, Number(value) || 0));
    set({ position, anchorPosition: position, anchorTime: now(),
      playback: state.playback === "stopped" ? "paused" : state.playback });
  },
  tick: () => {
    const state = get();
    if (!state.active || state.playback !== "playing") return;
    const position = positionAt(state, now());
    if (state.held && position >= state.plan.duration) { set({ position: 0, anchorPosition: 0, anchorTime: now() }); return; }
    set({ position, playback: position >= state.plan.duration ? "complete" : "playing" });
  },
  close: () => set({ active: false, plan: null, position: 0, playback: "stopped", audioFile: null, held: null }),
}));
