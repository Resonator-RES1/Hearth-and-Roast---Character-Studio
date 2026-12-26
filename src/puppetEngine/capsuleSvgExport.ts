import {
  buildCapsuleSvgPath,
  computeCapsuleMetrics,
  computeWardrobeLayerFit,
} from './capsuleEngine';
import {
  DIRECTION_META,
  INNER_SEAM_ALPHA,
  INNER_SEAM_WIDTH_RATIO,
  LIGNE_CLAIRE_INK,
  PAPER_CUTOUT_COLOR,
  PAPER_CUTOUT_DEFAULT_ENABLED,
  PAPER_CUTOUT_RADIUS_PX,
} from './constants';
import { shadeHex } from './capsuleRenderer';
import {
  formatSeamSplineSvgD,
  formatSeamSplineSvgQ,
  LOWER_WAIST_BLEED_PX,
  offsetSeamSplineY,
  scaleSeamSplineSpanX,
} from './outfitSeams';
import {
  getPieceUvBounds,
  resolvePaintedPieceForWardrobe,
} from './paintedAssets';
import type {
  CapsuleEvaluatedFrame,
  CapsuleLayerId,
  CapsuleRigPreset,
  Direction4,
  PaintableWardrobeSlotId,
} from './types';

const SVG_HEX_RE = /^#[0-9a-fA-F]{6}$/;

function safeSvgHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && SVG_HEX_RE.test(val) ? val : fallback;
}

function f(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

function renderPuppetSvgLayers(
  frame: CapsuleEvaluatedFrame,
  preset: CapsuleRigPreset,
  hiddenLayers: Set<CapsuleLayerId>,
  soloLayers: Set<CapsuleLayerId>,
  layerOpacity: Record<CapsuleLayerId, number>,
  showRig: boolean,
  paperCutout = PAPER_CUTOUT_DEFAULT_ENABLED
): string {
  const { wardrobe, proportions, finish } = preset;
  const m = computeCapsuleMetrics(proportions);
  const isFront = frame.orientation === 'FRONT_34';
  const isGrey = finish === 'GREYSCALE_STUDY';
  const ink = isGrey ? '#2A3136' : LIGNE_CLAIRE_INK;
  const sw = wardrobe.inkWidth || 2.5;
  const softSw = Math.max(0.85, sw * INNER_SEAM_WIDTH_RATIO);
  const hasHat = wardrobe.hatStyle !== 'none';

  const wool = isGrey ? '#D6DADE' : safeSvgHex(wardrobe.woolBaseHex, '#F2E7D5');
  const feet = isGrey ? '#BFC5CB' : safeSvgHex(wardrobe.feetTintHex, '#A0745A');
  const garment = isGrey ? '#B3BAC1' : safeSvgHex(wardrobe.garmentHex, '#D2A679');
  const bottom = isGrey ? '#7D858E' : safeSvgHex(wardrobe.bottomHex, '#4B636E');
  const apron = isGrey ? '#89929B' : safeSvgHex(wardrobe.apronHex, '#6B7D5C');
  const scarf = isGrey ? '#7A838C' : safeSvgHex(wardrobe.scarfOrBagHex, '#C4512D');
  const hair = isGrey ? '#69727B' : safeSvgHex(wardrobe.hairHex, '#4B362C');
  const hat = isGrey ? '#9DA6AF' : safeSvgHex(wardrobe.hatHex, '#5E4B41');

  const visible = (id: CapsuleLayerId) =>
    soloLayers.size > 0 ? soloLayers.has(id) : !hiddenLayers.has(id);

  const capsulePath = buildCapsuleSvgPath(m, frame.spineBend, frame.chestPuff);
  const clipId = `hr-bean-clip-${frame.direction}`;
  const cutoutFilterId = `hr-paper-cutout-${frame.direction}`;
  const fit = computeWardrobeLayerFit(
    m,
    proportions,
    wardrobe,
    frame.spineBend,
    frame.chestPuff,
    isFront
  );
  const cutoutFilterDef = paperCutout
    ? `<filter id="${cutoutFilterId}" x="-20%" y="-20%" width="140%" height="140%">` +
      `<feMorphology in="SourceAlpha" operator="dilate" radius="${f(PAPER_CUTOUT_RADIUS_PX)}" result="dilated"/>` +
      `<feFlood flood-color="${PAPER_CUTOUT_COLOR}" flood-opacity="0.96" result="paperFill"/>` +
      `<feComposite in="paperFill" in2="dilated" operator="in" result="cutoutEdge"/>` +
      `<feMerge><feMergeNode in="cutoutEdge"/><feMergeNode in="SourceGraphic"/></feMerge>` +
      `</filter>`
    : '';
  const defsMarkup = `<defs><clipPath id="${clipId}"><path d="${capsulePath}"/></clipPath>${cutoutFilterDef}</defs>`;
  const shadowOut: string[] = [];
  const out: string[] = [];

  const wrap = (id: CapsuleLayerId, inner: string) => {
    if (!visible(id) || !inner) return '';
    const op = layerOpacity[id] ?? 1;
    if (op <= 0.01) return '';
    return `<g data-layer="${id}" opacity="${f(op)}">${inner}</g>`;
  };

  const paintedVectorsSvg = (slotId: PaintableWardrobeSlotId, customClipId?: string): string => {
    if (isGrey) return '';
    const piece = resolvePaintedPieceForWardrobe(wardrobe, slotId);
    if (!piece) return '';
    const shapes = isFront ? piece.frontVectors : piece.backVectors;
    if (!shapes || shapes.length === 0) return '';
    const b = getPieceUvBounds(slotId, m, fit);
    const inner = shapes
      .map((s) => `<path d="${s.d}" fill="${safeSvgHex(s.color, '#D4603A')}" fill-rule="evenodd"/>`)
      .join('');
    const group = `<g data-painted-slot="${slotId}" transform="translate(${f(b.x)} ${f(b.y)}) scale(${f(b.w)} ${f(b.h)})">${inner}</g>`;
    return customClipId ? `<g clip-path="url(#${customClipId})">${group}</g>` : group;
  };

  /** Unified single-stroke quadratic Bézier arm SVG (zero elbow seams!) */
  const bezierArmSvg = (curve: typeof frame.nearArmCurve, isFar: boolean) => {
    const { shoulder: S, elbow: C, hand: H } = curve;
    const armFill = frame.sleeveRule === 'bare' ? wool : garment;
    const fill = isFar ? shadeHex(armFill, -20) : armFill;
    const d = `M ${f(S.x)} ${f(S.y)} Q ${f(C.x)} ${f(C.y)} ${f(H.x)} ${f(H.y)}`;
    const armW = fit.anchors.armDiam;
    return (
      `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(armW + sw * 2)}" stroke-linecap="round"/>` +
      `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${f(armW)}" stroke-linecap="round"/>`
    );
  };

  for (const id of frame.drawOrder) {
    switch (id) {
      case 'L01': {
        const s = frame.shadowScale;
        shadowOut.push(
          wrap(
            'L01',
            `<ellipse cx="0" cy="2" rx="${f(34 * proportions.capsuleWidth * s)}" ry="${f(10.2 * s)}" fill="#0C1214" opacity="0.34"/>`
          )
        );
        break;
      }
      case 'L02': {
        const ff = frame.nodes.farFoot;
        const nf = frame.nodes.nearFoot;
        const toePull = isFront ? 13.0 : 12.2;
        const heelPull = isFront ? -9.0 : -9.8;
        const footD = `M ${f(heelPull)} -1.2 C ${f(heelPull - 0.8)} -11.8 ${f(toePull - 3.0)} -11.8 ${f(toePull - 0.8)} -3.0 Q ${f(toePull + 1.4)} 2.2 ${f(toePull - 3.2)} 4.2 L ${f(heelPull + 2.4)} 4.2 Q ${f(heelPull - 0.5)} 4.0 ${f(heelPull)} -1.2 Z`;
        const footColor =
          wardrobe.footwearStyle !== 'none' ? safeSvgHex(wardrobe.footwearHex, feet) : feet;
        const footG = (node: typeof ff, color: string) =>
          `<g transform="translate(${f(node.x)} ${f(node.y)}) rotate(${f((node.rotation * 180) / Math.PI)}) scale(${f(node.scaleX)} ${f(node.scaleY)})"><path d="${footD}" fill="${color}" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"/></g>`;
        out.push(wrap('L02', footG(ff, shadeHex(footColor, -20)) + footG(nf, footColor)));
        break;
      }
      case 'L03': {
        if (wardrobe.hairBackStyle === 'none') break;
        const l = frame.layers.L03;
        const deg = (l.rotation * 180) / Math.PI;
        const w = fit.anchors.headWidth * 0.5 + 4.4;
        const topY = fit.anchors.crownTop.y - 3;
        const hemY = wardrobe.hairBackStyle === 'long_flow' ? fit.anchors.hipLine.y : fit.anchors.napeLine.y + 12;
        out.push(
          wrap(
            'L03',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f(deg)}) scale(${f(l.scaleX)} ${f(l.scaleY)})"><path d="M 0 ${f(topY)} C ${f(w * 0.82)} ${f(topY)} ${f(w * 1.06)} ${f(topY + 24)} ${f(w)} ${f(hemY)} Q 0 ${f(hemY + 10)} ${f(-w)} ${f(hemY)} C ${f(-w * 1.06)} ${f(topY + 24)} ${f(-w * 0.82)} ${f(topY)} 0 ${f(topY)} Z" fill="${isFront ? shadeHex(hair, -20) : hair}" stroke="${ink}" stroke-width="${f(sw)}"/></g>`
          )
        );
        break;
      }
      case 'L04': {
        if (wardrobe.offHandPropStyle === 'none') break;
        const l = frame.layers.L04;
        out.push(
          wrap(
            'L04',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)})"><rect x="-8" y="-12" width="16" height="14" rx="3" fill="#F2E6D5" stroke="${ink}" stroke-width="${f(sw)}"/></g>`
          )
        );
        break;
      }
      case 'L05': {
        out.push(wrap('L05', bezierArmSvg(frame.farArmCurve, true)));
        break;
      }
      case 'L06': {
        const com = frame.nodes.bodyCom;
        out.push(
          wrap(
            'L06',
            `<g transform="translate(${f(com.x)} ${f(com.y)}) rotate(${f((com.rotation * 180) / Math.PI)}) scale(${f(com.scaleX)} ${f(com.scaleY)})"><path d="${capsulePath}" fill="${wool}" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"/></g>`
          )
        );
        break;
      }
      case 'L07a': {
        const bottomStyle = wardrobe.bottomStyle ?? 'none';
        if (bottomStyle === 'none') break;
        const com = frame.nodes.bodyCom;
        const tucked = frame.tucked;
        const waistSeam = scaleSeamSplineSpanX(frame.seamAnchors.masterWaistSeam, 12);
        const topSeam = tucked ? waistSeam : offsetSeamSplineY(waistSeam, -LOWER_WAIST_BLEED_PX);
        const botY = m.bottomLocalY + 24;
        const fillD =
          `${formatSeamSplineSvgD(topSeam)} L ${f(topSeam.p2.x)} ${f(botY)} L ${f(topSeam.p0.x)} ${f(botY)} Z`;
        const topStroke = tucked
          ? `<path d="${formatSeamSplineSvgD(waistSeam)}" fill="none" stroke="${ink}" stroke-width="${f(softSw)}" stroke-opacity="${f(INNER_SEAM_ALPHA)}" stroke-linecap="round"/>`
          : '';
        const paintedBottomSvg = paintedVectorsSvg('bottom');
        out.push(
          wrap(
            'L07a',
            `<g transform="translate(${f(com.x)} ${f(com.y)}) rotate(${f((com.rotation * 180) / Math.PI)}) scale(${f(com.scaleX)} ${f(com.scaleY)})">` +
              `<g clip-path="url(#${clipId})"><path d="${fillD}" fill="${bottom}"/>${paintedBottomSvg}${topStroke}</g>` +
              `<path d="${capsulePath}" fill="none" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"/>` +
              `</g>`
          )
        );
        break;
      }
      case 'L07b': {
        if (wardrobe.garmentStyle === 'none') break;
        const com = frame.nodes.bodyCom;
        const tucked = frame.tucked;
        const hasBottom = (wardrobe.bottomStyle ?? 'none') !== 'none';
        const collarSeam = scaleSeamSplineSpanX(frame.seamAnchors.collarAnchor, 12);
        const waistSeam = scaleSeamSplineSpanX(
          hasBottom
            ? frame.seamAnchors.masterWaistSeam
            : offsetSeamSplineY(
                frame.seamAnchors.masterWaistSeam,
                fit.topHemY - frame.seamAnchors.masterWaistSeam.p0.y
              ),
          12
        );
        const bandD =
          `${formatSeamSplineSvgD(collarSeam)} L ${f(waistSeam.p2.x)} ${f(waistSeam.p2.y)} ${formatSeamSplineSvgQ(waistSeam, true)} Z`;
        const waistStroke =
          !tucked || !hasBottom
            ? `<path d="${formatSeamSplineSvgD(waistSeam)}" fill="none" stroke="${ink}" stroke-width="${f(softSw)}" stroke-opacity="${f(INNER_SEAM_ALPHA)}" stroke-linecap="round"/>`
            : '';
        const paintedGarmentSvg = paintedVectorsSvg('garment');
        out.push(
          wrap(
            'L07b',
            `<g transform="translate(${f(com.x)} ${f(com.y)}) rotate(${f((com.rotation * 180) / Math.PI)}) scale(${f(com.scaleX)} ${f(com.scaleY)})">` +
              `<g clip-path="url(#${clipId})">` +
              `<path d="${bandD}" fill="${garment}"/>` +
              paintedGarmentSvg +
              `<path d="${formatSeamSplineSvgD(collarSeam)}" fill="none" stroke="${ink}" stroke-width="${f(softSw)}" stroke-opacity="${f(INNER_SEAM_ALPHA)}" stroke-linecap="round"/>` +
              waistStroke +
              `</g>` +
              `<path d="${capsulePath}" fill="none" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"/>` +
              `</g>`
          )
        );
        break;
      }
      case 'L08': {
        if (wardrobe.apronStyle === 'none') break;
        const l = frame.layers.L08;
        const yTop = wardrobe.apronStyle === 'waist_bistro_apron' ? fit.anchors.waistLine.y : fit.anchors.chestCenter.y;
        const yBot = fit.anchors.apronHem.y;
        const w = fit.anchors.apronHem.halfW + fit.apronSkirtBotFlare;
        const apronClip = `hr-apron-clip-${frame.direction}`;
        const paintedApronSvg = paintedVectorsSvg('apron', apronClip);
        out.push(
          wrap(
            'L08',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})">` +
              (paintedApronSvg
                ? `<defs><clipPath id="${apronClip}"><rect x="${f(-w * 0.78)}" y="${f(yTop)}" width="${f(w * 1.56)}" height="${f(yBot - yTop)}" rx="6"/></clipPath></defs>`
                : '') +
              `<rect x="${f(-w * 0.78)}" y="${f(yTop)}" width="${f(w * 1.56)}" height="${f(yBot - yTop)}" rx="6" fill="${apron}"/>` +
              paintedApronSvg +
              `<rect x="${f(-w * 0.78)}" y="${f(yTop)}" width="${f(w * 1.56)}" height="${f(yBot - yTop)}" rx="6" fill="none" stroke="${ink}" stroke-width="${f(sw)}"/>` +
              `</g>`
          )
        );
        break;
      }
      case 'L09': {
        if (wardrobe.scarfOrBagStyle === 'none') break;
        const l = frame.layers.L09;
        const yNeck = fit.anchors.neckCollar.y + 2;
        const w = fit.neckWrapHalfW;
        const scarfClip = `hr-scarf-clip-${frame.direction}`;
        const paintedScarfSvg = paintedVectorsSvg('scarfOrBag', scarfClip);
        out.push(
          wrap(
            'L09',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})">` +
              (paintedScarfSvg
                ? `<defs><clipPath id="${scarfClip}"><rect x="${f(-w)}" y="${f(yNeck - 3)}" width="${f(w * 2)}" height="14" rx="7"/></clipPath></defs>`
                : '') +
              `<rect x="${f(-w)}" y="${f(yNeck - 3)}" width="${f(w * 2)}" height="14" rx="7" fill="${scarf}"/>` +
              paintedScarfSvg +
              `<rect x="${f(-w)}" y="${f(yNeck - 3)}" width="${f(w * 2)}" height="14" rx="7" fill="none" stroke="${ink}" stroke-width="${f(sw)}"/>` +
              `</g>`
          )
        );
        break;
      }
      case 'L10': {
        if (!wardrobe.hairCrownStyle || wardrobe.hairCrownStyle === 'none') break;
        const l = frame.layers.L10;
        const topY = fit.anchors.crownTop.y - (hasHat ? 0.5 : 4.2);
        const w = fit.anchors.headWidth * 0.5 + (hasHat ? 2.4 : 4.2);
        out.push(
          wrap(
            'L10',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})"><path d="M ${f(-w)} ${f(fit.anchors.faceCenter.y)} C ${f(-w * 1.05)} ${f(topY)} ${f(w * 1.05)} ${f(topY)} ${f(w)} ${f(fit.anchors.faceCenter.y)} Z" fill="${hair}" stroke="${ink}" stroke-width="${f(sw)}"/></g>`
          )
        );
        break;
      }
      case 'L11': {
        if (!isFront) break;
        const l = frame.layers.L11;
        out.push(
          wrap(
            'L11',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})">` +
              `<ellipse cx="-12.2" cy="0" rx="2.8" ry="3.5" fill="${ink}"/>` +
              `<ellipse cx="12.2" cy="0" rx="2.8" ry="3.5" fill="${ink}"/>` +
              `<path d="M -5 5.8 Q 0 10.6 5 5.8" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>` +
              `</g>`
          )
        );
        break;
      }
      case 'L12': {
        if (!isFront || wardrobe.hairFrontStyle === 'none') break;
        const l = frame.layers.L12;
        const w = fit.anchors.headWidth * 0.5 + 2.8;
        const browY = fit.anchors.browLine.y;
        const topY = hasHat ? fit.anchors.hatRim.y - 4 : fit.anchors.crownTop.y + 2;
        out.push(
          wrap(
            'L12',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})"><path d="M ${f(-w * 0.85)} ${f(browY + 6)} Q 0 ${f(topY)} ${f(w * 0.85)} ${f(browY + 6)} Q 0 ${f(browY - 2)} ${f(-w * 0.85)} ${f(browY + 6)} Z" fill="${hair}" stroke="${ink}" stroke-width="${f(softSw)}" stroke-opacity="${f(INNER_SEAM_ALPHA * 1.15)}"/></g>`
          )
        );
        break;
      }
      case 'L13': {
        if (hasHat || !wardrobe.hairExtensionStyle || wardrobe.hairExtensionStyle === 'none') break;
        const l = frame.layers.L13;
        out.push(
          wrap(
            'L13',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})"><circle cx="0" cy="-10" r="12.5" fill="${hair}" stroke="${ink}" stroke-width="${f(sw)}"/></g>`
          )
        );
        break;
      }
      case 'L14': {
        if (!hasHat) break;
        const l = frame.layers.L14;
        const hw = fit.hatRimHalfW;
        const hatClip = `hr-hat-clip-${frame.direction}`;
        const hatCrownD = `M ${f(-hw * 0.9)} 12 C ${f(-hw)} -20 ${f(hw)} -20 ${f(hw * 0.9)} 12 Z`;
        const paintedHatSvg = paintedVectorsSvg('headwear', hatClip);
        out.push(
          wrap(
            'L14',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)}) scale(${f(l.scaleX)} ${f(l.scaleY)})">` +
              (paintedHatSvg
                ? `<defs><clipPath id="${hatClip}"><path d="${hatCrownD}"/></clipPath></defs>`
                : '') +
              `<path d="${hatCrownD}" fill="${hat}"/>` +
              paintedHatSvg +
              `<path d="${hatCrownD}" fill="none" stroke="${ink}" stroke-width="${f(sw)}"/>` +
              `<rect x="${f(-hw * 0.98)}" y="5" width="${f(hw * 1.96)}" height="13.5" rx="6.5" fill="${shadeHex(hat, -6)}" stroke="${ink}" stroke-width="${f(sw)}"/>` +
              (wardrobe.hatStyle === 'pom_beanie'
                ? `<circle cx="0" cy="-19" r="9" fill="${hat}" stroke="${ink}" stroke-width="${f(sw)}"/>`
                : '') +
              `</g>`
          )
        );
        break;
      }
      case 'L15': {
        out.push(wrap('L15', bezierArmSvg(frame.nearArmCurve, false)));
        break;
      }
      case 'L16': {
        if (wardrobe.mainPropStyle === 'none') break;
        const l = frame.layers.L16;
        out.push(
          wrap(
            'L16',
            `<g transform="translate(${f(l.x)} ${f(l.y)}) rotate(${f((l.rotation * 180) / Math.PI)})"><rect x="-8.5" y="-13" width="17" height="15.5" rx="3.8" fill="#F2E6D5" stroke="${ink}" stroke-width="${f(sw)}"/></g>`
          )
        );
        break;
      }
    }
  }

  const rigMarkup = showRig
    ? `<g stroke="#52B3A6" stroke-width="1.5" fill="none">` +
      `<path d="M ${f(frame.nodes.root.x)} ${f(frame.nodes.root.y)} L ${f(frame.nodes.bodyCom.x)} ${f(frame.nodes.bodyCom.y)} L ${f(frame.nodes.crownAnchor.x)} ${f(frame.nodes.crownAnchor.y)}"/>` +
      `<path d="M ${f(frame.nearArmCurve.shoulder.x)} ${f(frame.nearArmCurve.shoulder.y)} Q ${f(frame.nearArmCurve.elbow.x)} ${f(frame.nearArmCurve.elbow.y)} ${f(frame.nearArmCurve.hand.x)} ${f(frame.nearArmCurve.hand.y)}" stroke="#E3B261"/>` +
      `</g>`
    : '';

  const characterGroup = paperCutout
    ? `<g data-paper-cutout="true" filter="url(#${cutoutFilterId})">${out.join('')}</g>`
    : out.join('');

  return defsMarkup + shadowOut.join('') + characterGroup + rigMarkup;
}

export function buildTurnaroundSvgMarkup(params: {
  preset: CapsuleRigPreset;
  framesByDir: Record<Direction4, CapsuleEvaluatedFrame>;
  hiddenLayers: Set<CapsuleLayerId>;
  soloLayers: Set<CapsuleLayerId>;
  layerOpacity: Record<CapsuleLayerId, number>;
  showRig?: boolean;
  paperCutout?: boolean;
}): string {
  const dirs: Direction4[] = ['NE', 'NW', 'SE', 'SW'];
  const cellW = 240;
  const cellH = 220;
  const w = cellW * 2;
  const h = cellH * 2;
  const paperCutout = params.paperCutout ?? PAPER_CUTOUT_DEFAULT_ENABLED;

  const cells = dirs.map((dir, i) => {
    const frame = params.framesByDir[dir];
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = col * cellW + cellW * 0.5;
    const floorY = row * cellH + cellH * 0.78;
    const mirror = DIRECTION_META[dir].mirror ? -1 : 1;
    const body = renderPuppetSvgLayers(
      frame,
      params.preset,
      params.hiddenLayers,
      params.soloLayers,
      params.layerOpacity,
      Boolean(params.showRig),
      paperCutout
    );
    return (
      `<g transform="translate(${f(cx)} ${f(floorY)}) scale(${mirror} 1)">${body}</g>` +
      `<text x="${f(cx)}" y="${f(row * cellH + cellH - 14)}" fill="#8AE0D4" font-family="ui-monospace,monospace" font-size="11" text-anchor="middle">${DIRECTION_META[dir].code}</text>`
    );
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="background:#0D1517">${cells.join('')}</svg>`;
}

export interface VectorSvgSheetViewSlot {
  dir: Direction4;
  cx: number;
  floorY: number;
  scale: number;
  mirror: 1 | -1;
  frame: CapsuleEvaluatedFrame;
}

export function renderStyle4VectorSvgSheet(params: {
  cw: number;
  ch: number;
  views: VectorSvgSheetViewSlot[];
  preset: CapsuleRigPreset;
  hiddenLayers: Set<CapsuleLayerId>;
  soloLayers: Set<CapsuleLayerId>;
  layerOpacity: Record<CapsuleLayerId, number>;
  showRig?: boolean;
  paperCutout?: boolean;
}): string {
  const w = Math.max(1, Math.round(params.cw));
  const h = Math.max(1, Math.round(params.ch));
  const paperCutout = params.paperCutout ?? PAPER_CUTOUT_DEFAULT_ENABLED;
  const cells = params.views.map((slot) => {
    const body = renderPuppetSvgLayers(
      slot.frame,
      params.preset,
      params.hiddenLayers,
      params.soloLayers,
      params.layerOpacity,
      Boolean(params.showRig),
      paperCutout
    );
    const sx = slot.scale * slot.mirror;
    const sy = slot.scale;
    return (
      `<g transform="translate(${f(slot.cx)} ${f(slot.floorY)}) scale(${f(sx)} ${f(sy)})">${body}</g>` +
      `<text x="${f(slot.cx)}" y="${f(slot.floorY + 28)}" fill="#8AE0D4" font-family="ui-monospace,monospace" font-size="11" text-anchor="middle">${DIRECTION_META[slot.dir].code}</text>`
    );
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="background:#0D1517">${cells.join('')}</svg>`;
}

