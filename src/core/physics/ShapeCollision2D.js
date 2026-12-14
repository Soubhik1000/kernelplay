/**
 * ShapeCollision2D — contact generation for rounded convex shapes.
 *
 * Every collider piece is one of:
 *   circle   t = 0, n = 1, r = radius
 *   polygon  t = 1, n >= 3, r = 0            (convex, counter-clockwise)
 *   segment  t = 1, n = 2, r = 0 (edge) or r > 0 (capsule)
 *
 * collide(A, B, out) fills `out` and returns true when the pieces touch:
 *   out.nx, out.ny   normal pointing from A to B
 *   out.pts          [{ x, y, sep }]  up to 2 contact points, sep <= 0 means overlap
 *
 * Used by Physics2DOBB. Pure functions, no engine state.
 */

const FLIP_TOL = 0.1;     // px — prefer A as the reference face unless B is clearly better
const VERTEX_TOL = 0.1;   // px — beyond this gap, check the vertex regions
const PARALLEL = -0.98;   // faces this parallel are always clipped (2 points, stable)

let _sv = 0; // scratch: last separation from findMaxSep
let _s = 0, _t = 0; // scratch: segment fractions

// ───────────────────────── building shapes ─────────────────────────

/** World-space shape with the same layout as a local one. */
export function makeWorldShape(local) {
    const n = local.n;
    const poly = local.t === 1;
    return {
        t: local.t,
        n,
        r: local.r,
        x: new Array(n).fill(0),
        y: new Array(n).fill(0),
        nx: poly ? new Array(n).fill(0) : null,
        ny: poly ? new Array(n).fill(0) : null,
        minX: 0, minY: 0, maxX: 0, maxY: 0,
    };
}

/** Rotate by (c, s) = (cos, sin) and move to origin (ox, oy). */
export function updateWorldShape(w, l, ox, oy, c, s) {
    const n = w.n;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    for (let i = 0; i < n; i++) {
        const lx = l.x[i], ly = l.y[i];
        const x = ox + c * lx - s * ly;
        const y = oy + s * lx + c * ly;
        w.x[i] = x;
        w.y[i] = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (w.nx) {
            w.nx[i] = c * l.nx[i] - s * l.ny[i];
            w.ny[i] = s * l.nx[i] + c * l.ny[i];
        }
    }

    const r = w.r;
    w.minX = minX - r; w.minY = minY - r;
    w.maxX = maxX + r; w.maxY = maxY + r;
}

// ───────────────────────── entry point ─────────────────────────

export function collide(A, B, out) {
    out.pts.length = 0;

    if (A.t === 0 && B.t === 0) return circleCircle(A, B, out);
    if (A.t === 0) return circlePoly(B, A, out, true);
    if (B.t === 0) return circlePoly(A, B, out, false);
    return polyPoly(A, B, out);
}

// ───────────────────────── circle cases ─────────────────────────

function circleCircle(A, B, out) {
    const dx = B.x[0] - A.x[0];
    const dy = B.y[0] - A.y[0];
    const d = Math.hypot(dx, dy);
    const R = A.r + B.r;
    if (d > R) return false;

    let nx = 0, ny = 1;
    if (d > 1e-9) { nx = dx / d; ny = dy / d; }

    const ax = A.x[0] + nx * A.r, ay = A.y[0] + ny * A.r;
    const bx = B.x[0] - nx * B.r, by = B.y[0] - ny * B.r;

    out.nx = nx; out.ny = ny;
    out.pts.push({ x: (ax + bx) / 2, y: (ay + by) / 2, sep: d - R });
    return true;
}

/**
 * P = polygon / segment piece, C = circle.
 * flipped = true when the circle is body A (so the A → B normal is C → P).
 */
function circlePoly(P, C, out, flipped) {
    const cx = C.x[0], cy = C.y[0];
    const R = P.r + C.r;
    const n = P.n;

    let best = -Infinity, bi = 0;
    for (let i = 0; i < n; i++) {
        const s = P.nx[i] * (cx - P.x[i]) + P.ny[i] * (cy - P.y[i]);
        if (s > best) { best = s; bi = i; }
    }
    if (best > R) return false;

    const i2 = (bi + 1) % n;
    const v1x = P.x[bi], v1y = P.y[bi];
    const v2x = P.x[i2], v2y = P.y[i2];
    const ex = v2x - v1x, ey = v2y - v1y;

    const u1 = (cx - v1x) * ex + (cy - v1y) * ey;
    const u2 = (cx - v2x) * -ex + (cy - v2y) * -ey;

    let nx, ny, sep, px, py;

    if (best > 1e-9 && (u1 < 0 || u2 < 0)) {
        // vertex region
        const vx = u1 < 0 ? v1x : v2x;
        const vy = u1 < 0 ? v1y : v2y;
        const dx = cx - vx, dy = cy - vy;
        const d = Math.hypot(dx, dy);
        if (d > R) return false;
        if (d > 1e-9) { nx = dx / d; ny = dy / d; } else { nx = P.nx[bi]; ny = P.ny[bi]; }
        sep = d - R;
        const sx = vx + nx * P.r, sy = vy + ny * P.r; // polygon surface
        const qx = cx - nx * C.r, qy = cy - ny * C.r; // circle surface
        px = (sx + qx) / 2; py = (sy + qy) / 2;
    } else {
        // face region
        nx = P.nx[bi]; ny = P.ny[bi];
        sep = best - R;
        const sx = cx - nx * best + nx * P.r;
        const sy = cy - ny * best + ny * P.r;
        const qx = cx - nx * C.r, qy = cy - ny * C.r;
        px = (sx + qx) / 2; py = (sy + qy) / 2;
    }

    // normal so far points P → C
    out.nx = flipped ? -nx : nx;
    out.ny = flipped ? -ny : ny;
    out.pts.push({ x: px, y: py, sep });
    return true;
}

// ───────────────────────── polygon / segment cases ─────────────────────────

function findMaxSep(A, B) {
    let best = -Infinity, bi = 0;
    for (let i = 0; i < A.n; i++) {
        const nx = A.nx[i], ny = A.ny[i];
        const vx = A.x[i], vy = A.y[i];
        let min = Infinity;
        for (let j = 0; j < B.n; j++) {
            const s = nx * (B.x[j] - vx) + ny * (B.y[j] - vy);
            if (s < min) min = s;
        }
        if (min > best) { best = min; bi = i; }
    }
    _sv = best;
    return bi;
}

function polyPoly(A, B, out) {
    const totalR = A.r + B.r;

    const ia = findMaxSep(A, B);
    const sa = _sv;
    if (sa > totalR) return false;

    const ib = findMaxSep(B, A);
    const sb = _sv;
    if (sb > totalR) return false;

    const flip = sb > sa + FLIP_TOL;
    const R = flip ? B : A;
    const I = flip ? A : B;
    const iR = flip ? ib : ia;
    const maxSep = flip ? sb : sa;

    // incident edge = the edge of I that faces the reference face most directly
    const nrx = R.nx[iR], nry = R.ny[iR];
    let iI = 0, minDot = Infinity;
    for (let j = 0; j < I.n; j++) {
        const d = I.nx[j] * nrx + I.ny[j] * nry;
        if (d < minDot) { minDot = d; iI = j; }
    }

    const iR2 = (iR + 1) % R.n;
    const iI2 = (iI + 1) % I.n;
    const v1x = R.x[iR], v1y = R.y[iR], v2x = R.x[iR2], v2y = R.y[iR2];
    const w1x = I.x[iI], w1y = I.y[iI], w2x = I.x[iI2], w2y = I.y[iI2];

    // Not touching on a face yet and the faces aren't parallel → maybe a vertex-vertex hit
    if (maxSep > VERTEX_TOL && minDot > PARALLEL) {
        segmentDistance(v1x, v1y, v2x, v2y, w1x, w1y, w2x, w2y);
        if ((_s === 0 || _s === 1) && (_t === 0 || _t === 1)) {
            const p1x = _s === 0 ? v1x : v2x, p1y = _s === 0 ? v1y : v2y;
            const p2x = _t === 0 ? w1x : w2x, p2y = _t === 0 ? w1y : w2y;
            const dx = p2x - p1x, dy = p2y - p1y;
            const d = Math.hypot(dx, dy);
            if (d > totalR) return false;

            let nx = nrx, ny = nry;
            if (d > 1e-9) { nx = dx / d; ny = dy / d; }

            const sx = p1x + nx * R.r, sy = p1y + ny * R.r;
            const qx = p2x - nx * I.r, qy = p2y - ny * I.r;

            out.nx = flip ? -nx : nx;
            out.ny = flip ? -ny : ny;
            out.pts.push({ x: (sx + qx) / 2, y: (sy + qy) / 2, sep: d - totalR });
            return true;
        }
    }

    return clipFaces(R, iR, v1x, v1y, v2x, v2y, I, w1x, w1y, w2x, w2y, flip, totalR, out);
}

function clipFaces(R, iR, v1x, v1y, v2x, v2y, I, w1x, w1y, w2x, w2y, flip, totalR, out) {
    let tx = v2x - v1x, ty = v2y - v1y;
    const len = Math.hypot(tx, ty);
    if (len < 1e-9) return false;
    tx /= len; ty /= len;

    const nrx = R.nx[iR], nry = R.ny[iR];

    // keep the part of the incident edge that lies beside the reference edge
    let q = clipSegment(w1x, w1y, w2x, w2y, -tx, -ty, -(tx * v1x + ty * v1y));
    if (!q) return false;
    q = clipSegment(q[0], q[1], q[2], q[3], tx, ty, tx * v2x + ty * v2y);
    if (!q) return false;

    for (let k = 0; k < 2; k++) {
        const qx = q[k * 2], qy = q[k * 2 + 1];
        const raw = nrx * (qx - v1x) + nry * (qy - v1y);
        const sep = raw - totalR;
        if (sep > 0) continue;

        // reference surface point and incident surface point, then the middle
        const sx = qx - nrx * raw + nrx * R.r;
        const sy = qy - nry * raw + nry * R.r;
        const ix = qx - nrx * I.r, iy = qy - nry * I.r;
        out.pts.push({ x: (sx + ix) / 2, y: (sy + iy) / 2, sep });
    }

    if (out.pts.length === 0) return false;

    out.nx = flip ? -nrx : nrx;
    out.ny = flip ? -nry : nry;
    return true;
}

/** Keep the part of segment (p0,p1) where dot(n, p) <= offset. */
function clipSegment(p0x, p0y, p1x, p1y, nx, ny, offset) {
    const d0 = nx * p0x + ny * p0y - offset;
    const d1 = nx * p1x + ny * p1y - offset;
    const o = [];
    if (d0 <= 0) o.push(p0x, p0y);
    if (d1 <= 0) o.push(p1x, p1y);
    if (d0 * d1 < 0) {
        const t = d0 / (d0 - d1);
        o.push(p0x + t * (p1x - p0x), p0y + t * (p1y - p0y));
    }
    return o.length >= 4 ? o : null;
}

/** Closest points between segments (p1,q1) and (p2,q2). Fractions go to _s, _t. */
function segmentDistance(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
    const d1x = q1x - p1x, d1y = q1y - p1y;
    const d2x = q2x - p2x, d2y = q2y - p2y;
    const rx = p1x - p2x, ry = p1y - p2y;
    const a = d1x * d1x + d1y * d1y;
    const e = d2x * d2x + d2y * d2y;
    const f = d2x * rx + d2y * ry;
    const EPS = 1e-12;
    const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

    let s, t;
    if (a <= EPS && e <= EPS) {
        s = 0; t = 0;
    } else if (a <= EPS) {
        s = 0; t = clamp(f / e);
    } else {
        const c = d1x * rx + d1y * ry;
        if (e <= EPS) {
            t = 0; s = clamp(-c / a);
        } else {
            const b = d1x * d2x + d1y * d2y;
            const denom = a * e - b * b;
            s = denom !== 0 ? clamp((b * f - c * e) / denom) : 0;
            t = (b * s + f) / e;
            if (t < 0) { t = 0; s = clamp(-c / a); }
            else if (t > 1) { t = 1; s = clamp((b - c) / a); }
        }
    }
    _s = s;
    _t = t;
}