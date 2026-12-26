import type { Z3ArchwayOpening } from '../compositeCompiler';
import type { MeshBatchCollector } from '../meshCollector';

export function buildClosingDoor3D(
  collector: MeshBatchCollector,
  arch: Pick<Z3ArchwayOpening, 'orientation' | 'x1' | 'y1'>,
  openS0: number,
  openS1: number,
  springZ: number,
  archRise: number,
  isFullArched: boolean
): void {
  const isH = arch.orientation === 'H';
  const centerConst = isH ? arch.y1 : arch.x1;
  const openSpan = Math.max(0.4, openS1 - openS0);
  const doorHalfT = 0.055;
  const midS = (openS0 + openS1) * 0.5;
  const pt = (s: number, perp: number, z: number): [number, number, number] =>
    isH ? [s, centerConst + perp, z] : [centerConst + perp, s, z];

  if (isFullArched) {
    const steps = 8;
    const nPos: [number, number, number] = isH ? [0, 0, 1] : [1, 0, 0];
    const nNeg: [number, number, number] = isH ? [0, 0, -1] : [-1, 0, 0];
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const a0 = openS0 + openSpan * t0;
      const a1 = openS0 + openSpan * t1;
      const top0 = springZ + Math.sin(Math.PI * t0) * archRise;
      const top1 = springZ + Math.sin(Math.PI * t1) * archRise;
      collector.addAuxWorldQuad(
        'closingDoor',
        pt(a0, doorHalfT, 0.02),
        pt(a1, doorHalfT, 0.02),
        pt(a1, doorHalfT, top1),
        pt(a0, doorHalfT, top0),
        nPos
      );
      collector.addAuxWorldQuad(
        'closingDoor',
        pt(a1, -doorHalfT, 0.02),
        pt(a0, -doorHalfT, 0.02),
        pt(a0, -doorHalfT, top0),
        pt(a1, -doorHalfT, top1),
        nNeg
      );
      collector.addAuxWorldQuad(
        'closingDoor',
        pt(a0, -doorHalfT, top0),
        pt(a0, doorHalfT, top0),
        pt(a1, doorHalfT, top1),
        pt(a1, -doorHalfT, top1),
        [0, 1, 0]
      );
    }
  } else {
    const doorTopZ = 1.48;
    collector.addAuxWorldBox(
      'closingDoor',
      isH ? openS0 : centerConst - doorHalfT,
      isH ? centerConst - doorHalfT : openS0,
      0.02,
      isH ? openS1 : centerConst + doorHalfT,
      isH ? centerConst + doorHalfT : openS1,
      doorTopZ,
      { skipBottom: true }
    );
  }

  const signHalfW = Math.min(0.46, openSpan * 0.34);
  const signBotZ = isFullArched ? 1.42 : 0.72;
  const signTopZ = signBotZ + 0.44;
  const signPerp = doorHalfT + 0.026;
  const nPos: [number, number, number] = isH ? [0, 0, 1] : [1, 0, 0];
  const nNeg: [number, number, number] = isH ? [0, 0, -1] : [-1, 0, 0];
  const signUvs: [[number, number], [number, number], [number, number], [number, number]] = [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ];
  collector.addAuxWorldQuad(
    'closingDoorSign',
    pt(midS - signHalfW, signPerp, signBotZ),
    pt(midS + signHalfW, signPerp, signBotZ),
    pt(midS + signHalfW, signPerp, signTopZ),
    pt(midS - signHalfW, signPerp, signTopZ),
    nPos,
    signUvs
  );
  collector.addAuxWorldQuad(
    'closingDoorSign',
    pt(midS + signHalfW, -signPerp, signBotZ),
    pt(midS - signHalfW, -signPerp, signBotZ),
    pt(midS - signHalfW, -signPerp, signTopZ),
    pt(midS + signHalfW, -signPerp, signTopZ),
    nNeg,
    signUvs
  );
}
