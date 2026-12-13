import { Component } from "../Component.js";

/**
 * ColliderPlusComponent — ColliderComponent + physics material + oriented box data.
 *
 * Register it under the SAME key you use today (e.g. "collider"), so debug draws,
 * scene registries and scripts keep working.
 *
 *   friction    0 = ice, 1 = rubber.  Two colliders combine as sqrt(fA * fB)
 *   bounciness  0 = no bounce, 1 = perfect bounce.  Two colliders combine as max(bA, bB)
 *
 * `bounds` is still the plain (un-rotated) AABB so existing code keeps working.
 * Physics2DOBB uses getOBB() / aabb, which respect the entity's world rotation.
 */
export class ColliderPlusComponent extends Component {
  constructor(options = {}) {
    super();

    const {
      width = 50,
      height = 50,
      isTrigger = false,
      friction = 0.4,
      bounciness = 0,
    } = options;

    this.width = width;
    this.height = height;
    this.isTrigger = isTrigger;
    this.friction = friction;
    this.bounciness = bounciness;

    this._bounds = { x: 0, y: 0, width: 0, height: 0 };
    this._aabb = { x: 0, y: 0, width: 0, height: 0 };
    this._obb = { cx: 0, cy: 0, hw: 0, hh: 0, angle: 0 };
    this._dirty = true;

    this.transform = null;
    this._gridKey = null;
  }

  init() {
    this.transform = this.entity.getComponent("transform");
    this.rebuildBounds();
  }

  /** Looked up fresh every time — never cached, so component add order can't break it. */
  get rigidbody2d() {
    return this.entity?.getComponent("rigidbody") || this.entity?.getComponent("rigidbody2d") || null;
  }

  rebuildBounds() {
    const t = this.transform;
    const wp = t.worldPosition;
    const ws = t.worldScale;

    const w = this.width * Math.abs(ws.x);
    const h = this.height * Math.abs(ws.y);

    this._bounds.x = wp.x - w / 2;
    this._bounds.y = wp.y - h / 2;
    this._bounds.width = w;
    this._bounds.height = h;
    this._dirty = false;
  }

  /** Un-rotated world AABB (compatible with the old collider). */
  get bounds() {
    this.rebuildBounds();
    return this._bounds;
  }

  /** World-space oriented box: centre, half extents and angle (radians). */
  getOBB(out = this._obb) {
    const t = this.transform;
    const wp = t.worldPosition;
    const ws = t.worldScale;
    out.cx = wp.x;
    out.cy = wp.y;
    out.hw = (this.width * Math.abs(ws.x)) / 2;
    out.hh = (this.height * Math.abs(ws.y)) / 2;
    out.angle = t.worldRotation.z;
    return out;
  }

  /** World AABB that fully contains the rotated box. */
  get aabb() {
    const o = this.getOBB();
    const c = Math.abs(Math.cos(o.angle));
    const s = Math.abs(Math.sin(o.angle));
    const ex = c * o.hw + s * o.hh;
    const ey = s * o.hw + c * o.hh;
    this._aabb.x = o.cx - ex;
    this._aabb.y = o.cy - ey;
    this._aabb.width = ex * 2;
    this._aabb.height = ey * 2;
    return this._aabb;
  }

  containsPoint(x, y) {
    const o = this.getOBB();
    const dx = x - o.cx;
    const dy = y - o.cy;
    const c = Math.cos(o.angle);
    const s = Math.sin(o.angle);
    // into the box's local space
    const lx = dx * c + dy * s;
    const ly = -dx * s + dy * c;
    return Math.abs(lx) <= o.hw && Math.abs(ly) <= o.hh;
  }
}