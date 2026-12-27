export function queueTarget(index: number, delta: 1 | -1, length: number, shuffle: boolean, offline: boolean) {
  if (delta > 0 && shuffle && length > 1) {
    const target = Math.floor(Math.random() * (length - 1));
    return target >= index ? target + 1 : target;
  }
  const target = index + delta;
  return offline && length > 0 && target >= length ? 0 : target;
}
