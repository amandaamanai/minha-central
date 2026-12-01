export function allocateCycle(weights, minutes) {
  if (weights.length === 0) return [];
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight, index) => {
    const exact = minutes * weight / totalWeight;
    const whole = Math.floor(exact);
    return { index, whole, remainder: exact - whole };
  });
  const result = shares.map(share => share.whole);
  const remaining = minutes - result.reduce((sum, value) => sum + value, 0);
  shares.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of shares.slice(0, remaining)) result[index]++;
  return result;
}
