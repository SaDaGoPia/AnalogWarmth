// Smoothly move an AudioParam. rampTime 0 = immediate.
export function ramp(ctx, param, value, rampTime) {
  const now = ctx.currentTime;
  if (!rampTime) param.setValueAtTime(value, now);
  else param.setTargetAtTime(value, now, rampTime / 3);
}
