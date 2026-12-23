// Which building hides which: a separating street plus the side the camera is on.
export function sortBuildings(list, cam) {
  const spans = list.map((b) => {
    const [x0, x1, z0, z1] = b.box, s = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => cam.p(x, 0, z)[0]);
    return [Math.min(...s), Math.max(...s)];
  });
  const behind = (a, b) => {
    const A = a.box, B = b.box, e = 0.5;
    if (A[2] >= B[3] - e) return true;
    if (B[2] >= A[3] - e) return false;
    if (A[0] >= B[1] - e) return cam.x < A[0];
    if (B[0] >= A[1] - e) return cam.x > A[1];
    return A[2] + A[3] > B[2] + B[3];
  };
  const back = list.map(() => []);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      if (spans[i][1] < spans[j][0] - 12 || spans[j][1] < spans[i][0] - 12) continue;
      if (behind(list[i], list[j])) back[j].push(i);
      else back[i].push(j);
    }
  const out = [], seen = new Uint8Array(list.length);
  const visit = (i) => {
    if (seen[i]) return;
    seen[i] = 1;
    back[i].forEach(visit);
    out.push(list[i]);
  };
  list.map((b, i) => [b.box[2], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => visit(i));
  return out;
}
