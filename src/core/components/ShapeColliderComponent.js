import { Component } from "../Component.js";

/**
 * ShapeColliderComponent — ONE component for every collider shape.
 *
 *   type "box"      width, height
 *   type "circle"   radius
 *   type "capsule"  width, height, direction ("vertical" | "horizontal")
 *   type "polygon"  points   (convex or concave — concave is split automatically)
 *   type "edge"     points   (a line / chain of lines), closed (loop it)
 *
 * Common: offset {x, y}, isTrigger, friction, bounciness
 *
 *   new ShapeColliderComponent({ type: "circle", radius: 20 })
 *   ShapeColliderComponent.capsule(30, 80)
 *   ShapeColliderComponent.polygon([{x:0,y:-30},{x:30,y:30},{x:-30,y:30}])
 *   ShapeColliderComponent.edge([{x:-200,y:0},{x:0,y:-40},{x:200,y:0}])
 *
 * Register it under your normal collider key ("collider").
 *
 * Real shape collision only exists in Physics2DOBB. In any other engine
 * (Physics2D, Physics2DSolver, Physics2DRigid) this component quietly acts as its
 * axis-aligned bounding box (`bounds`, `width`, `height`), so nothing breaks.
 */
export class ShapeColliderComponent extends Component {
  constructor(options = {}) {
    super();

    const {
      type = "box",
      width = 50,
      height = 50,
      radius = 25,
      direction = "vertical",
      points = [],
      closed = false,
      offset = { x: 0, y: 0 },
      isTrigger = false,
      friction = 0.4,
      bounciness = 0,
      warnFallback = true,
    } = options;

    this._type = type;
    this._w = width;
    this._h = height;
    this._radius = radius;
    this._direction = direction;
    this._points = normalizePoints(points);
    this._closed = closed;
    this._offset = new Proxy({ x: offset.x ?? 0, y: offset.y ?? 0 }, {
      set: (o, k, v) => { o[k] = v; this._ver++; return true; },
    });

    this.isTrigger = isTrigger;
    this.friction = friction;
    this.bounciness = bounciness;
    this.warnFallback = warnFallback;

    this.transform = null;
    this._ver = 0;            // bumped whenever a shape parameter changes
    this._data = null;        // scaled shape data (cached)
    this._unit = null;        // same at scale 1 (for width / height getters)
    this._engineChecked = false;
    this._bounds = { x: 0, y: 0, width: 0, height: 0 };
    this._obb = { cx: 0, cy: 0, hw: 0, hh: 0, angle: 0 };
    this._aabb = { x: 0, y: 0, width: 0, height: 0 };
    this._gridKey = null;
  }

  // ── factories ──────────────────────────────────────────────────────────

  static box(width, height, o = {}) { return new ShapeColliderComponent({ ...o, type: "box", width, height }); }
  static circle(radius, o = {}) { return new ShapeColliderComponent({ ...o, type: "circle", radius }); }
  static capsule(width, height, o = {}) { return new ShapeColliderComponent({ ...o, type: "capsule", width, height }); }
  static polygon(points, o = {}) { return new ShapeColliderComponent({ ...o, type: "polygon", points }); }
  static edge(points, o = {}) { return new ShapeColliderComponent({ ...o, type: "edge", points }); }

  // ── parameters (changing any of them rebuilds the shape) ───────────────

  get type() { return this._type; }
  set type(v) { this._type = v; this._ver++; }

  get radius() { return this._radius; }
  set radius(v) { this._radius = v; this._ver++; }

  get direction() { return this._direction; }
  set direction(v) { this._direction = v; this._ver++; }

  get points() { return this._points; }
  set points(v) { this._points = normalizePoints(v); this._ver++; }

  get closed() { return this._closed; }
  set closed(v) { this._closed = !!v; this._ver++; }

  get offset() { return this._offset; }
  set offset(v) { this._offset.x = v.x ?? 0; this._offset.y = v.y ?? 0; this._ver++; }

  /** Box / capsule: the parameter. Other shapes: the width of the shape's bounding box. */
  get width() {
    if (this._type === "box" || this._type === "capsule") return this._w;
    return this._unitData().size.w;
  }
  set width(v) { this._w = v; this._ver++; }

  get height() {
    if (this._type === "box" || this._type === "capsule") return this._h;
    return this._unitData().size.h;
  }
  set height(v) { this._h = v; this._ver++; }

  /** Call after editing `points` in place (points.push(...), points[i].x = ...). */
  invalidate() { this._ver++; }

  // ── component lifecycle ────────────────────────────────────────────────

  init() {
    this.transform = this.entity.getComponent("transform");
  }

  /** Looked up fresh every time — never cached. */
  get rigidbody2d() {
    return this.entity?.getComponent("rigidbody") || this.entity?.getComponent("rigidbody2d") || null;
  }

  // ── shape data for the physics engine ──────────────────────────────────

  /**
   * Scaled, entity-local shape description.
   *  fast      true → plain centred box (hx, hy): the engine's fastest path
   *  shapes    convex pieces: { t: 0 circle | 1 polygon/segment, n, x[], y[], nx[], ny[], r }
   *  outline   the original outline, for debug drawing
   *  size      bounding-box width / height, centroid, boundR (farthest point from the origin)
   *  minX..maxY local bounding box
   */
  getShapeData(sx = 1, sy = 1) {
    const d = this._data;
    if (d && d.ver === this._ver && d.sx === sx && d.sy === sy) return d;
    return (this._data = build(this, sx, sy));
  }

  _unitData() {
    if (!this._unit || this._unit.ver !== this._ver) this._unit = build(this, 1, 1);
    return this._unit;
  }

  // ── AABB fallback (what every non-OBB engine sees) ─────────────────────

  _data2() {
    const t = this.transform;
    const ws = t.worldScale;
    return this.getShapeData(Math.abs(ws.x), Math.abs(ws.y));
  }

  rebuildBounds() {
    const t = this.transform;
    const wp = t.worldPosition;
    const d = this._data2();

    this._bounds.x = wp.x + d.minX;
    this._bounds.y = wp.y + d.minY;
    this._bounds.width = d.maxX - d.minX;
    this._bounds.height = d.maxY - d.minY;
  }

  /** Un-rotated world AABB. Old engines read this. */
  get bounds() {
    if (!this._engineChecked) this._checkEngine();
    this.rebuildBounds();
    return this._bounds;
  }

  _checkEngine() {
    const engine = this.entity?.scene?.game?.physics;
    if (!engine) return; // not in a scene yet — check again later
    this._engineChecked = true;

    if (engine.usesOBB !== true && this.warnFallback && this._type !== "box") {
      console.warn(
        `ShapeCollider "${this._type}" on "${this.entity?.name}": the active physics engine ` +
        `(${engine.constructor?.name}) has no shape collision, so it uses the shape's bounding box. ` +
        `Use Physics2DOBB for real ${this._type} collision.`
      );
    }
  }

  /** Oriented bounding box of the whole shape (centre, half extents, angle). */
  getOBB(out = this._obb) {
    const t = this.transform;
    const wp = t.worldPosition;
    const angle = t.worldRotation.z;
    const d = this._data2();
    const lx = (d.minX + d.maxX) / 2;
    const ly = (d.minY + d.maxY) / 2;
    const c = Math.cos(angle), s = Math.sin(angle);
    out.cx = wp.x + c * lx - s * ly;
    out.cy = wp.y + s * lx + c * ly;
    out.hw = (d.maxX - d.minX) / 2;
    out.hh = (d.maxY - d.minY) / 2;
    out.angle = angle;
    return out;
  }

  /** World AABB that contains the rotated shape. */
  get aabb() {
    const o = this.getOBB();
    const c = Math.abs(Math.cos(o.angle)), s = Math.abs(Math.sin(o.angle));
    const ex = c * o.hw + s * o.hh;
    const ey = s * o.hw + c * o.hh;
    this._aabb.x = o.cx - ex;
    this._aabb.y = o.cy - ey;
    this._aabb.width = ex * 2;
    this._aabb.height = ey * 2;
    return this._aabb;
  }

  /** True shape test (mouse picking etc). */
  containsPoint(x, y) {
    const t = this.transform;
    const wp = t.worldPosition;
    const angle = t.worldRotation.z;
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = x - wp.x, dy = y - wp.y;
    const px = dx * c + dy * s;   // into entity-local space
    const py = -dx * s + dy * c;

    for (const sh of this._data2().shapes) {
      if (sh.t === 0) {
        if (Math.hypot(px - sh.x[0], py - sh.y[0]) <= sh.r) return true;
      } else if (sh.n === 2) {
        if (distToSegment(px, py, sh.x[0], sh.y[0], sh.x[1], sh.y[1]) <= Math.max(sh.r, 1e-6)) return true;
      } else {
        let inside = true;
        for (let i = 0; i < sh.n; i++) {
          if (sh.nx[i] * (px - sh.x[i]) + sh.ny[i] * (py - sh.y[i]) > 0) { inside = false; break; }
        }
        if (inside) return true;
      }
    }

    const d = this._data2();
    if (d.fast) return Math.abs(px) <= d.hx && Math.abs(py) <= d.hy;
    return false;
  }
}

// ───────────────────────── shape building ─────────────────────────

function build(col, sx, sy) {
  const type = col._type;
  const ox = col._offset.x * sx;
  const oy = col._offset.y * sy;

  const d = {
    type, sx, sy, ver: col._ver,
    fast: false, hx: 0, hy: 0,
    shapes: [],
    outline: [],
    closed: false,
    radius: 0,
    centroid: { x: ox, y: oy },
    size: { w: 0, h: 0 },
    minX: 0, minY: 0, maxX: 0, maxY: 0,
    boundR: 0,
  };

  switch (type) {
    case "circle": {
      const r = Math.abs(col._radius) * Math.max(sx, sy);
      d.radius = r;
      d.shapes.push(circle(ox, oy, r));
      break;
    }

    case "capsule": {
      const w = col._w * sx;
      const h = col._h * sy;
      const vertical = col._direction !== "horizontal";
      const r = (vertical ? w : h) / 2;
      const half = (vertical ? h : w) / 2 - r;
      d.radius = r;

      if (half <= 1e-6) {
        d.shapes.push(circle(ox, oy, Math.min(w, h) / 2)); // too short → a circle
      } else if (vertical) {
        d.shapes.push(segment(ox, oy - half, ox, oy + half, r));
      } else {
        d.shapes.push(segment(ox - half, oy, ox + half, oy, r));
      }
      break;
    }

    case "polygon": {
      const pts = col._points.map((p) => ({ x: p.x * sx + ox, y: p.y * sy + oy }));
      if (pts.length < 3) {
        warnOnce(col, "polygon needs at least 3 points");
        break;
      }
      const ccw = orient(pts);
      d.outline = ccw;
      d.centroid = polygonCentroid(ccw);
      if (isConvex(ccw)) d.shapes.push(polygon(ccw));
      else for (const tri of triangulate(ccw)) d.shapes.push(polygon(tri));
      break;
    }

    case "edge": {
      const pts = col._points.map((p) => ({ x: p.x * sx + ox, y: p.y * sy + oy }));
      if (pts.length < 2) {
        warnOnce(col, "edge needs at least 2 points");
        break;
      }
      d.outline = pts;
      d.closed = col._closed && pts.length > 2;
      const count = d.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < count; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-9) d.shapes.push(segment(a.x, a.y, b.x, b.y, 0));
      }
      d.centroid = {
        x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
        y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
      };
      break;
    }

    case "box":
    default: {
      const hx = (col._w * sx) / 2;
      const hy = (col._h * sy) / 2;
      d.hx = hx;
      d.hy = hy;
      d.outline = [
        { x: ox - hx, y: oy - hy }, { x: ox + hx, y: oy - hy },
        { x: ox + hx, y: oy + hy }, { x: ox - hx, y: oy + hy },
      ];
      if (ox === 0 && oy === 0) d.fast = true;          // centred box → engine fast path
      else d.shapes.push(polygon(d.outline));
      break;
    }
  }

  // bounding box + farthest point
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, far = 0;

  if (d.fast) {
    minX = -d.hx; maxX = d.hx; minY = -d.hy; maxY = d.hy;
    far = Math.hypot(d.hx, d.hy);
  } else {
    for (const sh of d.shapes) {
      for (let i = 0; i < sh.n; i++) {
        minX = Math.min(minX, sh.x[i] - sh.r);
        maxX = Math.max(maxX, sh.x[i] + sh.r);
        minY = Math.min(minY, sh.y[i] - sh.r);
        maxY = Math.max(maxY, sh.y[i] + sh.r);
        far = Math.max(far, Math.hypot(sh.x[i], sh.y[i]) + sh.r);
      }
    }
  }
  if (!Number.isFinite(minX)) { minX = minY = maxX = maxY = 0; }

  d.minX = minX; d.minY = minY; d.maxX = maxX; d.maxY = maxY;
  d.size.w = maxX - minX;
  d.size.h = maxY - minY;
  d.boundR = far;
  return d;
}

function circle(x, y, r) {
  return { t: 0, n: 1, x: [x], y: [y], nx: null, ny: null, r };
}

function segment(x0, y0, x1, y1, r) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dy / len, ny = -dx / len;
  return { t: 1, n: 2, x: [x0, x1], y: [y0, y1], nx: [nx, -nx], ny: [ny, -ny], r };
}

/** Convex, counter-clockwise points → local polygon with outward normals. */
function polygon(pts) {
  const n = pts.length;
  const sh = { t: 1, n, x: [], y: [], nx: [], ny: [], r: 0 };
  for (let i = 0; i < n; i++) { sh.x.push(pts[i].x); sh.y.push(pts[i].y); }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = sh.x[j] - sh.x[i], dy = sh.y[j] - sh.y[i];
    const len = Math.hypot(dx, dy) || 1;
    sh.nx.push(dy / len);
    sh.ny.push(-dx / len);
  }
  return sh;
}

// ───────────────────────── geometry helpers ─────────────────────────

function normalizePoints(points) {
  if (!points || points.length === 0) return [];
  if (typeof points[0] === "number") {
    const out = [];
    for (let i = 0; i + 1 < points.length; i += 2) out.push({ x: points[i], y: points[i + 1] });
    return out;
  }
  return points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }));
}

function signedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/** Make the winding positive (the physics engine expects it). */
function orient(pts) {
  return signedArea(pts) < 0 ? pts.slice().reverse() : pts.slice();
}

function isConvex(pts) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < -1e-9) return false;
  }
  return true;
}

function polygonCentroid(pts) {
  let cx = 0, cy = 0, a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const cr = p.x * q.y - q.x * p.y;
    a += cr;
    cx += (p.x + q.x) * cr;
    cy += (p.y + q.y) * cr;
  }
  if (Math.abs(a) < 1e-9) return { x: pts[0].x, y: pts[0].y };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/** Ear clipping — splits a concave polygon (counter-clockwise) into triangles. */
function triangulate(pts) {
  const idx = pts.map((_, i) => i);
  const tris = [];
  let guard = 0;

  while (idx.length > 3 && guard++ < 10000) {
    let found = false;
    for (let i = 0; i < idx.length; i++) {
      const a = pts[idx[(i + idx.length - 1) % idx.length]];
      const b = pts[idx[i]];
      const c = pts[idx[(i + 1) % idx.length]];

      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (cross <= 1e-9) continue; // reflex or flat corner

      let blocked = false;
      for (const j of idx) {
        const p = pts[j];
        if (p === a || p === b || p === c) continue;
        if (inTriangle(p, a, b, c)) { blocked = true; break; }
      }
      if (blocked) continue;

      tris.push([a, b, c]);
      idx.splice(i, 1);
      found = true;
      break;
    }
    if (!found) idx.splice(0, 1); // degenerate input — drop a vertex and keep going
  }

  if (idx.length === 3) tris.push(idx.map((i) => pts[i]));
  return tris;
}

function inTriangle(p, a, b, c) {
  const d1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const d2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
  const d3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
  return d1 >= 0 && d2 >= 0 && d3 >= 0;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function warnOnce(col, msg) {
  if (col._warned) return;
  col._warned = true;
  console.warn(`ShapeCollider on "${col.entity?.name}": ${msg}`);
}