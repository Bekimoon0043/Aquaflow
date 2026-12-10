import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useICANPreviewStore } from '../icanPreviewStore';

const pattern = (name, seconds) => ({ id: name, name, steps: [{ duration_ms: seconds * 1000, groups: {} }] });
const store = () => useICANPreviewStore.getState();
const song = { name: 'song.mp3' };

describe('trying a look in the 3D preview', () => {
  let time;
  beforeEach(() => {
    time = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => time);
    store().close();
    store().replace(pattern('show', 50), 1, song);
    store().seek(20);
  });

  it('plays the look without the song and gives the show back where it was', () => {
    expect(store().audition(pattern('look', 4))).toBe(true);
    expect(store()).toMatchObject({ playback: 'playing', position: 0, audioFile: null });
    expect(store().plan.name).toBe('look');
    time += 5000; store().tick(); // past the end: it loops
    expect(store()).toMatchObject({ playback: 'playing', position: 0 });
    store().audition(pattern('other', 4));
    store().endAudition();
    expect(store()).toMatchObject({ held: null, position: 20, playback: 'paused', audioFile: song });
    expect(store().plan.name).toBe('show');
  });
  it('is refused while the show plays', () => {
    store().play();
    expect(store().audition(pattern('look', 4))).toBe(false);
    expect(store().plan.name).toBe('show');
  });
  it('an edit during the try updates the waiting show', () => {
    store().audition(pattern('look', 4));
    store().replace(pattern('edited', 30), 1, null);
    expect(store().plan.name).toBe('look');
    store().play();
    expect(store()).toMatchObject({ held: null, playback: 'playing', position: 20, audioFile: song });
    expect(store().plan.name).toBe('edited');
  });
  it('seek, stop and an empty show all end it cleanly', () => {
    store().audition(pattern('look', 4)); store().seek(7);
    expect(store()).toMatchObject({ held: null, position: 7 });
    store().audition(pattern('look', 4)); store().stop();
    expect(store()).toMatchObject({ held: null, position: 0, playback: 'stopped' });
    store().close();
    store().audition(pattern('look', 4)); store().endAudition();
    expect(store()).toMatchObject({ held: null, active: false, plan: null, playback: 'stopped' });
  });
});
