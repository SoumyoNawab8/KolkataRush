// Joins two surveys of one route: the second carries on from the first and names the entries at its open end that it replaces.

const without = (list, gone) => {
  const skip = new Set(gone);
  return list.filter((_, i) => !skip.has(i));
};

export function joinMaps(a, b) {
  const near = (list) => list.filter(([s]) => s < b.cut);
  return {
    ...a,
    finishS: b.finishS,
    marks: b.marks,
    axis: [...a.axis.filter((p) => p[4] <= b.cut), ...b.axis],
    signals: [...a.signals.filter((s) => s < b.cut), ...b.signals],
    stops: [...near(a.stops), ...b.stops],
    opens: { L: [...near(a.opens.L), ...b.opens.L], R: [...near(a.opens.R), ...b.opens.R] },
    roads: [...without(a.roads, b.drop.roads), ...b.roads],
    buildings: [...without(a.buildings, b.drop.buildings), ...b.buildings],
    far: [...without(a.far, b.drop.far), ...b.far],
    water: [...a.water, ...b.water],
    parks: [...a.parks, ...b.parks],
    // The viaducts of the second part are drawn apart from the first, so they keep their own lines and stations.
    beyond: { metro: b.metro, stations: b.stations, line2: b.line2, stations2: b.stations2 },
  };
}
