import { Component } from "../Component.js";

const EPS = 1e-8;

// scratch object for decompose() — avoids allocations in the hot path
const _d = { rot: 0, sx: 1, sy: 1 };

/**
 * Split a 2D affine matrix into rotation + scale (skew is ignored).
 * Rotation is returned in radians, normalised to (-PI, PI].
 */
function decompose(m, out) {
  const sx = Math.hypot(m.a, m.b);
  if (sx > EPS) {
    out.rot = Math.atan2(m.b, m.a);
    out.sx = sx;
    out.sy = (m.a * m.d - m.b * m.c) / sx; // keeps the sign if the matrix is mirrored
  } else {
    const sy = Math.hypot(m.c, m.d);
    out.rot = sy > EPS ? Math.atan2(-m.c, m.d) : 0;
    out.sx = 0;
    out.sy = sy;
  }
  return out;
}

function hasRigidbody(entity) {
  return !!(entity.getComponent("rigidbody2d") || entity.getComponent("rigidbody"));
}

/**
 * TransformComponent
 *
 * `position`, `rotation`, `scale` are LOCAL values (relative to the parent).
 * For an entity with no parent they are the same as the world values, so
 * existing code keeps working unchanged.
 *
 * `worldPosition`, `worldRotation`, `worldScale` are the final values after all
 * parents are applied. Renderers, colliders and anything that needs the real
 * on-screen position should read these.
 *
 * Rotation is in radians. 2D (rotation.z) is exact. rotation.x / rotation.y and
 * scale.z are inherited additively / multiplicatively (no full 3D matrix yet).
 */
export class TransformComponent extends Component {
  constructor(options = {}) {
    super();

    const { position = {}, rotation = {}, scale = {} } = options;

    // renderers: "something changed, refresh your cache" (renderers clear this)
    this._dirty = true;
    // internal: the cached world transform is stale (renderers never clear this)
    this._worldDirty = true;

    // defaults are merged so { x, y } without z no longer produces undefined
    this._position = this._makeProxy({ x: 0, y: 0, z: 0, ...position });
    this._rotation = this._makeProxy({ x: 0, y: 0, z: 0, ...rotation });
    this._scale = this._makeProxy({ x: 1, y: 1, z: 1, ...scale });

    // cached world state — recomputed lazily by _updateWorld()
    this._m = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
    this._wPos = { x: 0, y: 0, z: 0 };
    this._wRot = { x: 0, y: 0, z: 0 };
    this._wScale = { x: 1, y: 1, z: 1 };
  }

  _makeProxy(target) {
    return new Proxy(target, {
      set: (obj, prop, value) => {
        if (obj[prop] !== value) {
          obj[prop] = value;
          this._markChanged();
        }
        return true;
      },
    });
  }

  // ── Local values (unchanged API) ──────────────────────────────────────

  get position() { return this._position; }
  get rotation() { return this._rotation; }
  get scale() { return this._scale; }

  getPosition() {
    return { x: this._position.x, y: this._position.y, z: this._position.z };
  }

  translate(dx = 0, dy = 0, dz = 0) {
    if (dx === 0 && dy === 0 && dz === 0) return;
    this._position.x += dx;
    this._position.y += dy;
    this._position.z += dz;
  }

  setPosition(x, y, z = this._position.z) {
    if (typeof x === "object") {
      this._position.x = x.x;
      this._position.y = x.y;
      this._position.z = x.z ?? this._position.z;
    } else {
      this._position.x = x;
      this._position.y = y;
      this._position.z = z;
    }
  }

  setRotation(x, y, z) {
    this._rotation.x = x;
    this._rotation.y = y;
    this._rotation.z = z;
  }

  setScale(x, y, z = this._scale.z) {
    this._scale.x = x;
    this._scale.y = y;
    this._scale.z = z;
  }

  // ── World values (read-only, cached) ──────────────────────────────────

  get worldPosition() { this._updateWorld(); return this._wPos; }
  get worldRotation() { this._updateWorld(); return this._wRot; }
  get worldScale() { this._updateWorld(); return this._wScale; }

  getWorldPosition() {
    const p = this.worldPosition;
    return { x: p.x, y: p.y, z: p.z };
  }

  /** Move the entity so its WORLD position is (x, y, z). Works with any parent. */
  setWorldPosition(x, y, z) {
    if (typeof x === "object") { z = x.z; y = x.y; x = x.x; }

    const p = this._parentTransform();
    if (!p) {
      this._position.x = x;
      this._position.y = y;
      if (z !== undefined) this._position.z = z;
      return;
    }

    p._updateWorld();
    const pm = p._m;
    const det = pm.a * pm.d - pm.b * pm.c;
    if (Math.abs(det) > EPS) {
      const dx = x - pm.tx;
      const dy = y - pm.ty;
      this._position.x = (pm.d * dx - pm.c * dy) / det;
      this._position.y = (pm.a * dy - pm.b * dx) / det;
    }
    if (z !== undefined && p._wScale.z !== 0) {
      this._position.z = (z - p._wPos.z) / p._wScale.z;
    }
  }

  /** Rotate the entity so its WORLD rotation is (x, y, z) in radians. */
  setWorldRotation(x, y, z) {
    const p = this._parentTransform();
    if (!p) {
      this._rotation.x = x;
      this._rotation.y = y;
      this._rotation.z = z;
      return;
    }
    p._updateWorld();
    this._rotation.x = x - p._wRot.x;
    this._rotation.y = y - p._wRot.y;
    this._rotation.z = z - p._wRot.z;
  }

  // ── Dirty tracking ────────────────────────────────────────────────────

  markDirty() { this._markChanged(); }

  clearDirty() { this._dirty = false; }

  _markChanged() {
    this._dirty = true;
    this._invalidateWorld();
  }

  /**
   * Mark this transform's world cache stale, and every descendant's too.
   * Invariant: if a transform is world-dirty, all its descendants are too,
   * so we can stop as soon as we hit one that is already dirty.
   */
  _invalidateWorld() {
    if (this._worldDirty) return;
    this._worldDirty = true;

    const kids = this.entity && this.entity._children;
    if (!kids) return;
    for (let i = 0; i < kids.length; i++) {
      const ct = kids[i].getComponent("transform");
      if (ct) {
        ct._dirty = true;
        ct._invalidateWorld();
      }
    }
  }

  /** Like _invalidateWorld but never stops early (used after re-parenting). */
  _forceInvalidate() {
    this._dirty = true;
    this._worldDirty = true;

    const kids = this.entity && this.entity._children;
    if (!kids) return;
    for (let i = 0; i < kids.length; i++) {
      const ct = kids[i].getComponent("transform");
      if (ct) ct._forceInvalidate();
    }
  }

  // ── Hierarchy rules ───────────────────────────────────────────────────

  /**
   * A child with a rigidbody whose parent has NO rigidbody is "detached":
   * physics owns its position, so parent motion does not carry it.
   * If the parent also has a rigidbody, the child follows the parent normally.
   */
  _isDetached() {
    const e = this.entity;
    const p = e && e._parent;
    if (!p) return false;
    return hasRigidbody(e) && !hasRigidbody(p);
  }

  /** The parent's transform that actually affects this one, or null. */
  _parentTransform() {
    const e = this.entity;
    const p = e && e._parent;
    if (!p) return null;
    if (this._isDetached()) return null;
    return p.getComponent("transform") || null;
  }

  // ── World computation ─────────────────────────────────────────────────

  _updateWorld() {
    if (!this._worldDirty) return;

    const pos = this._position;
    const rot = this._rotation;
    const sc = this._scale;
    const m = this._m;
    const wp = this._wPos;
    const wr = this._wRot;
    const ws = this._wScale;

    const cos = Math.cos(rot.z);
    const sin = Math.sin(rot.z);
    // local 2x3 matrix: T * R * S
    const la = cos * sc.x;
    const lb = sin * sc.x;
    const lc = -sin * sc.y;
    const ld = cos * sc.y;

    const p = this._parentTransform();

    if (!p) {
      // root (or detached rigidbody): world == local, copied exactly
      m.a = la; m.b = lb; m.c = lc; m.d = ld;
      m.tx = pos.x; m.ty = pos.y;

      wp.x = pos.x; wp.y = pos.y; wp.z = pos.z;
      wr.x = rot.x; wr.y = rot.y; wr.z = rot.z;
      ws.x = sc.x; ws.y = sc.y; ws.z = sc.z;
    } else {
      p._updateWorld();
      const pm = p._m;

      // world = parentWorld * local
      m.a = pm.a * la + pm.c * lb;
      m.b = pm.b * la + pm.d * lb;
      m.c = pm.a * lc + pm.c * ld;
      m.d = pm.b * lc + pm.d * ld;
      m.tx = pm.a * pos.x + pm.c * pos.y + pm.tx;
      m.ty = pm.b * pos.x + pm.d * pos.y + pm.ty;

      const pwp = p._wPos;
      const pwr = p._wRot;
      const pws = p._wScale;

      wp.x = m.tx;
      wp.y = m.ty;
      wp.z = pwp.z + pos.z * pws.z;

      wr.x = pwr.x + rot.x;
      wr.y = pwr.y + rot.y;

      ws.z = pws.z * sc.z;

      decompose(m, _d);
      wr.z = _d.rot;
      ws.x = _d.sx;
      ws.y = _d.sy;
    }

    this._worldDirty = false;
  }

  // ── Re-parenting support (called by Entity.setParent) ────────────────

  /** Snapshot the current world transform so it can be re-applied later. */
  _captureWorld() {
    this._updateWorld();
    const wp = this._wPos;
    const wr = this._wRot;
    const ws = this._wScale;
    return {
      m: { ...this._m },
      x: wp.x, y: wp.y, z: wp.z,
      rx: wr.x, ry: wr.y, rz: wr.z,
      sx: ws.x, sy: ws.y, sz: ws.z,
    };
  }

  /**
   * Set the LOCAL values so that, under the entity's CURRENT parent,
   * the world transform equals the snapshot (Unity's worldPositionStays).
   */
  _applyWorld(s) {
    this._forceInvalidate();

    const pos = this._position;
    const rot = this._rotation;
    const sc = this._scale;

    const p = this._parentTransform();

    if (!p) {
      pos.x = s.x; pos.y = s.y; pos.z = s.z;
      rot.x = s.rx; rot.y = s.ry; rot.z = s.rz;
      sc.x = s.sx; sc.y = s.sy; sc.z = s.sz;
      return;
    }

    p._updateWorld();
    const pm = p._m;
    const det = pm.a * pm.d - pm.b * pm.c;
    if (Math.abs(det) < EPS) return; // parent is collapsed (zero scale) — can't invert

    // inverse of the parent matrix
    const ia = pm.d / det;
    const ib = -pm.b / det;
    const ic = -pm.c / det;
    const id = pm.a / det;
    const itx = (pm.c * pm.ty - pm.d * pm.tx) / det;
    const ity = (pm.b * pm.tx - pm.a * pm.ty) / det;

    // local = inverse(parent) * world
    const w = s.m;
    const L = {
      a: ia * w.a + ic * w.b,
      b: ib * w.a + id * w.b,
      c: ia * w.c + ic * w.d,
      d: ib * w.c + id * w.d,
      tx: ia * w.tx + ic * w.ty + itx,
      ty: ib * w.tx + id * w.ty + ity,
    };

    decompose(L, _d);
    pos.x = L.tx;
    pos.y = L.ty;
    rot.z = _d.rot;
    sc.x = _d.sx;
    sc.y = _d.sy;

    const pz = p._wPos.z;
    const psz = p._wScale.z;
    pos.z = psz !== 0 ? (s.z - pz) / psz : s.z;
    sc.z = psz !== 0 ? s.sz / psz : s.sz;
    rot.x = s.rx - p._wRot.x;
    rot.y = s.ry - p._wRot.y;
  }
}