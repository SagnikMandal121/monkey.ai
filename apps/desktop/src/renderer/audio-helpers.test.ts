import { describe, it, expect } from 'vitest';
import { micConstraints, CUE_FREQ } from './audio-helpers';

describe('micConstraints', () => {
  it('uses the system default when no deviceId is given', () => {
    const c = micConstraints();
    expect(c.deviceId).toBeUndefined();
    expect(c.channelCount).toBe(1);
  });

  it('pins the device when deviceId is given', () => {
    expect(micConstraints('mic-123').deviceId).toEqual({ exact: 'mic-123' });
  });
});

describe('cue frequencies', () => {
  it('uses distinct frequencies for each cue', () => {
    expect(new Set(Object.values(CUE_FREQ)).size).toBe(3);
  });
});
