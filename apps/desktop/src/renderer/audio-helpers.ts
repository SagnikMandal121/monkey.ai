export type CueKind = 'start' | 'done' | 'error';

export const CUE_FREQ: Record<CueKind, number> = {
  start: 660,
  done: 880,
  error: 220,
};

/** Build microphone constraints, optionally pinning a specific input device. */
export function micConstraints(deviceId?: string): MediaTrackConstraints {
  const constraints: MediaTrackConstraints = {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
  };
  if (deviceId) constraints.deviceId = { exact: deviceId };
  return constraints;
}
