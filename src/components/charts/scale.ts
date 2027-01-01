/** Whole-number steps for an axis that starts at zero: 0, 5, 10, 15. At most four steps. */
export function axisTicks(max: number): number[] {
  const rough = Math.max(max, 1) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(1, [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough)!)
  const ticks = [0]
  while (ticks.at(-1)! < Math.max(max, 1)) ticks.push(ticks.at(-1)! + step)
  return ticks
}

/** Moves labels apart that would lie on top of each other. None goes below the lowest position, the axis. */
export function separateLabels(positions: number[], gap: number, lowest: number): number[] {
  const order = positions.map((position, index) => ({ position, index })).sort((a, b) => a.position - b.position)
  for (let i = 1; i < order.length; i++) {
    const overlap = gap - (order[i]!.position - order[i - 1]!.position)
    if (overlap > 0) {
      order[i - 1]!.position -= overlap / 2
      order[i]!.position += overlap / 2
    }
  }
  let limit = lowest
  for (const label of order.toReversed()) {
    label.position = Math.min(label.position, limit)
    limit = label.position - gap
  }
  return order.sort((a, b) => a.index - b.index).map(({ position }) => position)
}

/** Which points get a label below the axis, so that neighbours never touch. */
export function labelledPoints(count: number, width: number, labelWidth: number): Set<number> {
  const every = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(width / labelWidth))))
  const shown = new Set<number>()
  // Counted from the end, because the latest day matters most.
  for (let index = count - 1; index >= 0; index -= every) shown.add(index)
  return shown
}
