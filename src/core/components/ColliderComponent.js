import { Component } from "../Component.js";

export class ColliderComponent extends Component {
  constructor(options = {}) {
    super();

    const {
      width = 50,
      height = 50,
      isTrigger = false
    } = options;

    this.width = width;
    this.height = height;
    this.isTrigger = isTrigger;

    // 🔥 cached AABB (world space)
    this._bounds = {
      x: 0,
      y: 0,
      width: 0,
      height: 0
    };

    this._dirty = true;

    // 🔥 Cached references
    this.transform = null;
    this.rigidbody2d = null;

    // 🔥 Grid tracking
    this._gridKey = null;
  }

  init() {
    this.transform = this.entity.getComponent("transform");
    this.rigidbody2d = this.entity.getComponent("rigidbody2d"); // 🔥 cache this
    this.rebuildBounds();
  }

  rebuildBounds() {
    const t = this.transform;

    // 🔥 WORLD values — a child collider follows its parent's move / rotate / scale
    const wp = t.worldPosition;
    const ws = t.worldScale;

    // abs() so a mirrored (negative) scale never produces a negative width
    const w = this.width * Math.abs(ws.x);
    const h = this.height * Math.abs(ws.y);

    this._bounds.x = wp.x - w / 2;
    this._bounds.y = wp.y - h / 2;
    this._bounds.width = w;
    this._bounds.height = h;

    this._dirty = false;
  }

  get bounds() {
    // rebuilt on every read — worldPosition/worldScale are cached, so this is cheap
    this.rebuildBounds();
    return this._bounds;
  }

  containsPoint(x, y) {
    const b = this.bounds;
    return (
      x >= b.x &&
      x <= b.x + b.width &&
      y >= b.y &&
      y <= b.y + b.height
    );
  }
}