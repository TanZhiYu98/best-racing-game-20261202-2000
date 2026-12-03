const SPLITS = 16;

export function recordSplits(car, race) {
  if (car.preStart) return;
  const elapsed = race.t - race.raceStart;
  const interval = race.track.length / SPLITS;
  for (; car.nextSplit <= race.laps * SPLITS && car.progress >= car.nextSplit * interval; car.nextSplit++) {
    car.splits[car.nextSplit] = elapsed;
  }
}

export function timingRows(race, order) {
  const leader = order[0];
  return order.map((car, index) => {
    const split = car.nextSplit - 1;
    const gap = car.finished && leader.finished
      ? car.finishTime - leader.finishTime
      : car.splits[split] - (leader.splits[split] ?? car.splits[split]);
    return {
      place: index + 1, tag: car.tag, livery: car.livery, isPlayer: car === race.player,
      gapText: index ? '+' + Math.max(0, gap || 0).toFixed(2) : 'LEAD',
    };
  });
}
