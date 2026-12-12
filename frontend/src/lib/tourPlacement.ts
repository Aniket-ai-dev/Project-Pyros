export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export type PreferredPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';
export type ArrowSide = 'top' | 'bottom' | 'left' | 'right' | 'none';

export interface SolveTourCardLayoutInput {
  targetRect: TourRect | null;
  cardWidth: number;
  cardHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  preferredPlacement?: PreferredPlacement;
  safeTop?: number;
  safeEdge?: number;
  spotlightPad?: number;
  gap?: number;
}

export interface SolvedTourCardLayout {
  cardTop: number;
  cardLeft: number;
  arrowSide: ArrowSide;
  /** Offset in pixels along the edge bearing the caret (vertical px for left/right arrows, horizontal px for top/bottom). */
  arrowOffsetPx: number;
  isDockedFallback: boolean;
  overlapArea: number;
}

export interface BackdropStripRects {
  top: TourRect;
  bottom: TourRect;
  left: TourRect;
  right: TourRect;
  hole: TourRect;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

function computeIntersectionArea(a: TourRect, b: TourRect): number {
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) {
    return 0;
  }
  const xOverlap = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  const yOverlap = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return xOverlap * yOverlap;
}

function getSidePriorityOrder(preferred: PreferredPlacement): ('right' | 'left' | 'bottom' | 'top')[] {
  switch (preferred) {
    case 'left':
      return ['left', 'right', 'bottom', 'top'];
    case 'bottom':
      return ['bottom', 'top', 'right', 'left'];
    case 'top':
      return ['top', 'bottom', 'right', 'left'];
    case 'right':
    case 'center':
    default:
      return ['right', 'left', 'bottom', 'top'];
  }
}

function isPureSidePlacement(
  cardBox: TourRect,
  rawTargetBox: TourRect,
  side: 'right' | 'left' | 'bottom' | 'top',
): boolean {
  switch (side) {
    case 'right':
      return cardBox.left >= rawTargetBox.left + rawTargetBox.width - 1;
    case 'left':
      return cardBox.left + cardBox.width <= rawTargetBox.left + 1;
    case 'bottom':
      return cardBox.top >= rawTargetBox.top + rawTargetBox.height - 1;
    case 'top':
      return cardBox.top + cardBox.height <= rawTargetBox.top + 1;
  }
}

/**
 * Compute four non-overlapping dimmed backdrop rectangles that frame a
 * completely pass-through spotlight hole around `targetRect`.
 */
export function computeBackdropStrips(
  targetRect: TourRect | null,
  viewportWidth: number,
  viewportHeight: number,
  pad = 6,
): BackdropStripRects {
  const vw = Math.max(0, viewportWidth);
  const vh = Math.max(0, viewportHeight);

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return {
      top: { top: 0, left: 0, width: vw, height: vh },
      bottom: { top: vh, left: 0, width: vw, height: 0 },
      left: { top: 0, left: 0, width: 0, height: 0 },
      right: { top: 0, left: vw, width: 0, height: 0 },
      hole: { top: vh / 2, left: vw / 2, width: 0, height: 0 },
    };
  }

  const holeLeft = Math.round(clamp(targetRect.left - pad, 0, vw));
  const holeTop = Math.round(clamp(targetRect.top - pad, 0, vh));
  const holeRight = Math.round(clamp(targetRect.left + targetRect.width + pad, 0, vw));
  const holeBottom = Math.round(clamp(targetRect.top + targetRect.height + pad, 0, vh));
  const holeHeight = Math.max(0, holeBottom - holeTop);
  const holeWidth = Math.max(0, holeRight - holeLeft);

  return {
    top: { top: 0, left: 0, width: vw, height: holeTop },
    bottom: { top: holeBottom, left: 0, width: vw, height: Math.max(0, vh - holeBottom) },
    left: { top: holeTop, left: 0, width: holeLeft, height: holeHeight },
    right: { top: holeTop, left: holeRight, width: Math.max(0, vw - holeRight), height: holeHeight },
    hole: { top: holeTop, left: holeLeft, width: holeWidth, height: holeHeight },
  };
}

/**
 * Choose a viewport-safe card position that minimizes (and eliminates whenever space
 * allows) intersection with both the sticky top bar and the highlighted control.
 */
export function solveTourCardLayout(input: SolveTourCardLayoutInput): SolvedTourCardLayout {
  const {
    targetRect,
    cardWidth,
    cardHeight,
    viewportWidth,
    viewportHeight,
    preferredPlacement = 'right',
    safeTop = 74,
    safeEdge = 14,
    spotlightPad = 6,
    gap = 12,
  } = input;

  const usableW = Math.max(220, viewportWidth - safeEdge * 2);
  const usableH = Math.max(150, viewportHeight - safeTop - safeEdge);
  const cw = Math.min(Math.max(220, cardWidth), usableW);
  const ch = Math.min(Math.max(140, cardHeight), usableH);

  const minX = safeEdge;
  const maxX = Math.max(safeEdge, viewportWidth - cw - safeEdge);
  const minY = safeTop;
  const maxY = Math.max(safeTop, viewportHeight - ch - safeEdge);

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0 || preferredPlacement === 'center') {
    const centerLeft = Math.round(clamp((viewportWidth - cw) / 2, minX, maxX));
    const centerTop = Math.round(clamp(safeTop + (usableH - ch) / 2, minY, maxY));
    return {
      cardTop: centerTop,
      cardLeft: centerLeft,
      arrowSide: 'none',
      arrowOffsetPx: 0,
      isDockedFallback: false,
      overlapArea: 0,
    };
  }

  // Clip target bounds to the visible screen so off-screen tail portions don't reject valid cards.
  const rawLeft = clamp(targetRect.left, 0, viewportWidth);
  const rawTop = clamp(targetRect.top, 0, viewportHeight);
  const rawRight = clamp(targetRect.left + targetRect.width, 0, viewportWidth);
  const rawBottom = clamp(targetRect.top + targetRect.height, 0, viewportHeight);
  const rawBox: TourRect = {
    left: rawLeft,
    top: rawTop,
    width: Math.max(0, rawRight - rawLeft),
    height: Math.max(0, rawBottom - rawTop),
  };

  const padLeft = clamp(targetRect.left - spotlightPad, 0, viewportWidth);
  const padTop = clamp(targetRect.top - spotlightPad, 0, viewportHeight);
  const padRight = clamp(targetRect.left + targetRect.width + spotlightPad, 0, viewportWidth);
  const padBottom = clamp(targetRect.top + targetRect.height + spotlightPad, 0, viewportHeight);
  const padBox: TourRect = {
    left: padLeft,
    top: padTop,
    width: Math.max(0, padRight - padLeft),
    height: Math.max(0, padBottom - padTop),
  };

  const targetCx = rawBox.left + rawBox.width / 2;
  const targetCy = rawBox.top + rawBox.height / 2;
  const sideOrder = getSidePriorityOrder(preferredPlacement);

  interface CandidateEval {
    left: number;
    top: number;
    side: 'right' | 'left' | 'bottom' | 'top';
    arrowSide: ArrowSide;
    rawOverlap: number;
    padOverlap: number;
    pureSide: boolean;
    score: number;
    isDockedFallback: boolean;
  }

  const candidates: CandidateEval[] = [];

  sideOrder.forEach((side, sideRank) => {
    const alignVariants =
      side === 'right' || side === 'left'
        ? [targetCy - ch / 2, padBox.top, padBox.top + padBox.height - ch]
        : [targetCx - cw / 2, padBox.left, padBox.left + padBox.width - cw];

    alignVariants.forEach((crossCoord, alignRank) => {
      let rawCardLeft = minX;
      let rawCardTop = minY;
      let arrowSide: ArrowSide = 'none';

      if (side === 'right') {
        rawCardLeft = padRight + gap;
        rawCardTop = crossCoord;
        arrowSide = 'left';
      } else if (side === 'left') {
        rawCardLeft = padLeft - cw - gap;
        rawCardTop = crossCoord;
        arrowSide = 'right';
      } else if (side === 'bottom') {
        rawCardLeft = crossCoord;
        rawCardTop = padBottom + gap;
        arrowSide = 'top';
      } else {
        rawCardLeft = crossCoord;
        rawCardTop = padTop - ch - gap;
        arrowSide = 'bottom';
      }

      const clampedLeft = clamp(rawCardLeft, minX, maxX);
      const clampedTop = clamp(rawCardTop, minY, maxY);
      const cardBox: TourRect = { left: clampedLeft, top: clampedTop, width: cw, height: ch };

      const rawOverlap = computeIntersectionArea(cardBox, rawBox);
      const padOverlap = computeIntersectionArea(cardBox, padBox);
      const pureSide = isPureSidePlacement(cardBox, rawBox, side);
      const clampShift = Math.abs(clampedLeft - rawCardLeft) + Math.abs(clampedTop - rawCardTop);
      const distPenalty = Math.hypot(clampedLeft + cw / 2 - targetCx, clampedTop + ch / 2 - targetCy) * 0.04;

      const score =
        rawOverlap * 100000 +
        padOverlap * 200 +
        (pureSide ? 0 : 12000) +
        clampShift * 8 +
        sideRank * 90 +
        alignRank * 18 +
        distPenalty;

      candidates.push({
        left: clampedLeft,
        top: clampedTop,
        side,
        arrowSide: pureSide ? arrowSide : 'none',
        rawOverlap,
        padOverlap,
        pureSide,
        score,
        isDockedFallback: !pureSide || rawOverlap > 0,
      });
    });
  });

  // Safe corner docks act as predictable last-resort spots when a target fills most of the screen.
  const cornerDocks: { left: number; top: number }[] = [
    { left: maxX, top: maxY },
    { left: minX, top: maxY },
    { left: maxX, top: minY },
    { left: minX, top: minY },
  ];

  cornerDocks.forEach((dock, idx) => {
    const cardBox: TourRect = { left: dock.left, top: dock.top, width: cw, height: ch };
    const rawOverlap = computeIntersectionArea(cardBox, rawBox);
    const padOverlap = computeIntersectionArea(cardBox, padBox);
    const score = rawOverlap * 100000 + padOverlap * 200 + 25000 + idx * 10;
    candidates.push({
      left: dock.left,
      top: dock.top,
      side: 'bottom',
      arrowSide: 'none',
      rawOverlap,
      padOverlap,
      pureSide: false,
      score,
      isDockedFallback: true,
    });
  });

  candidates.sort((a, b) => a.score - b.score);
  const winner = candidates[0];

  const cardLeft = Math.round(winner.left);
  const cardTop = Math.round(winner.top);

  let arrowOffsetPx = 0;
  if (winner.arrowSide === 'left' || winner.arrowSide === 'right') {
    arrowOffsetPx = Math.round(clamp(targetCy - cardTop, 24, ch - 24));
  } else if (winner.arrowSide === 'top' || winner.arrowSide === 'bottom') {
    arrowOffsetPx = Math.round(clamp(targetCx - cardLeft, 26, cw - 26));
  }

  return {
    cardTop,
    cardLeft,
    arrowSide: winner.arrowSide,
    arrowOffsetPx,
    isDockedFallback: winner.isDockedFallback,
    overlapArea: Math.round(winner.rawOverlap),
  };
}
