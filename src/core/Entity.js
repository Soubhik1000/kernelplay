function isRigidbodyKey(name) {
  return name === "rigidbody2d" || name === "rigidbody";
}

export class Entity {
  static _nextId = 1;

  constructor(name = "Entity", tag = "Untagged") {
    this.id = Entity._nextId++;
    this.name = name;
    this.components = {};
    this._componentCache = Object.create(null);
    this.active = true;

    this.scene = null;
    this.tag = tag;
    this.layer = 0; // Default layer
    this.zIndex = 0;
    this.started = false;
    this._destroyed = false;

    // 🔥 Hierarchy
    this._parent = null;
    this._children = [];
  }

  // ─────────────────────────────────────────────────────────────────────
  //  COMPONENTS
  // ─────────────────────────────────────────────────────────────────────

  addComponent(name, component) {
    // A rigidbody changes whether this entity follows its parent (see
    // TransformComponent._isDetached), so keep the world transform steady.
    const t = this._parent && isRigidbodyKey(name) ? this.getComponent("transform") : null;
    const snap = t ? t._captureWorld() : null;

    this.components[name] = component;
    this._componentCache[name] = component;
    component.entity = this;

    if (snap) t._applyWorld(snap);

    // Register to scene if the entity is already in one
    if (this.scene) {
      this.scene._registerComponent(name, component);
    }

    if (component.init) component.init();
    if (component.onAttach) component.onAttach();

    return component;
  }

  getComponent(name) {
    // FAST PATH
    let comp = this._componentCache[name];
    if (comp) return comp;

    // fallback to main map
    comp = this.components[name];
    if (comp) {
      this._componentCache[name] = comp;
    }

    return comp;
  }

  removeComponent(name) {
    const t = this._parent && isRigidbodyKey(name) ? this.getComponent("transform") : null;
    const snap = t ? t._captureWorld() : null;

    delete this.components[name];
    delete this._componentCache[name];

    if (snap) t._applyWorld(snap);
  }

  // ─────────────────────────────────────────────────────────────────────
  //  HIERARCHY
  // ─────────────────────────────────────────────────────────────────────

  get parent() { return this._parent; }
  get parentId() { return this._parent ? this._parent.id : null; }

  /** Direct children. Treat as read-only — use setParent / addChild to change it. */
  get children() { return this._children; }
  get childIds() { return this._children.map((c) => c.id); }
  get childCount() { return this._children.length; }

  get root() {
    let e = this;
    while (e._parent) e = e._parent;
    return e;
  }

  /** True only if this entity AND every ancestor is active. */
  get activeInHierarchy() {
    let e = this;
    while (e) {
      if (!e.active) return false;
      e = e._parent;
    }
    return true;
  }

  /** Accepts an Entity or a numeric id (needs the entity to be in a scene). */
  _resolveEntity(ref) {
    if (ref instanceof Entity) return ref;
    if (typeof ref === "number" && this.scene) return this.scene.findById(ref);
    return null;
  }

  isDescendantOf(other) {
    let e = this._parent;
    while (e) {
      if (e === other) return true;
      e = e._parent;
    }
    return false;
  }

  /**
   * Parent, un-parent or re-parent this entity.
   *
   *   child.setParent(parent)          // parent (keeps world position)
   *   child.setParent(parentId)        // by numeric id
   *   child.setParent(otherParent)     // re-parent
   *   child.setParent(null)            // un-parent (back to scene root)
   *   child.setParent(parent, false)   // keep LOCAL values instead (child jumps)
   *
   * Returns true on success, false if the request was refused.
   */
  setParent(parent, keepWorld = false) {
    // undefined almost always means a bug (e.g. a factory that returned nothing),
    // so refuse loudly instead of silently un-parenting. Use null to un-parent.
    if (parent === undefined) {
      console.warn(`Entity "${this.name}": setParent(undefined) — pass an entity, a numeric id, or null to un-parent`);
      return false;
    }

    let next = null;
    if (parent !== null) {
      next = this._resolveEntity(parent);
      if (!next) {
        console.warn(`Entity "${this.name}": setParent target not found`, parent);
        return false;
      }
    }

    if (next === this._parent) return true;

    if (next === this) {
      console.warn(`Entity "${this.name}": cannot parent an entity to itself`);
      return false;
    }
    if (next && next.isDescendantOf(this)) {
      console.warn(`Entity "${this.name}": cannot parent to its own descendant "${next.name}" (cycle)`);
      return false;
    }
    if (next && this.scene && next.scene && this.scene !== next.scene) {
      console.warn(`Entity "${this.name}": cannot parent across scenes`);
      return false;
    }
    if (next && next._destroyed) {
      console.warn(`Entity "${this.name}": cannot parent to a destroyed entity`);
      return false;
    }

    const t = this.getComponent("transform");
    const snap = keepWorld && t ? t._captureWorld() : null;

    const old = this._parent;
    if (old) {
      const i = old._children.indexOf(this);
      if (i !== -1) old._children.splice(i, 1);
    }

    this._parent = next;
    if (next) next._children.push(this);

    if (t) {
      if (snap) t._applyWorld(snap);
      else t._forceInvalidate();
    }

    for (const comp of Object.values(this.components)) {
      if (comp.onParentChanged) comp.onParentChanged(old, next);
    }

    return true;
  }

  /** Un-parent (same as setParent(null)). */
  detachFromParent(keepWorld = true) {
    return this.setParent(null, keepWorld);
  }

  addChild(child, keepWorld = true) {
    const c = this._resolveEntity(child);
    return c ? c.setParent(this, keepWorld) : false;
  }

  removeChild(child, keepWorld = true) {
    const c = this._resolveEntity(child);
    if (!c || c._parent !== this) return false;
    return c.setParent(null, keepWorld);
  }

  detachChildren(keepWorld = true) {
    for (const c of this._children.slice()) c.setParent(null, keepWorld);
  }

  getChild(index) {
    return this._children[index] ?? null;
  }

  /** Find a child by name. Searches the whole subtree unless recursive is false. */
  findChild(name, recursive = true) {
    for (const c of this._children) {
      if (c.name === name) return c;
    }
    if (recursive) {
      for (const c of this._children) {
        const hit = c.findChild(name, true);
        if (hit) return hit;
      }
    }
    return null;
  }

  /** All descendants, depth first. */
  getDescendants(out = []) {
    for (const c of this._children) {
      out.push(c);
      c.getDescendants(out);
    }
    return out;
  }

  // ─────────────────────────────────────────────────────────────────────
  //  LIFECYCLE
  // ─────────────────────────────────────────────────────────────────────

  _start() {
    if (this.started) return;
    this.started = true;

    for (const comp of Object.values(this.components)) {
      if (comp.enabled && comp.onStart) {
        comp.onStart();
      }
    }
  }

  update(dt) {
    if (!this.activeInHierarchy) return;
    for (const comp of Object.values(this.components)) {
      // Script start hook
      if (comp._internalStart) comp._internalStart();

      if (comp.update) comp.update(dt);
    }
  }

  fixedUpdate(dt) {
    for (const comp of Object.values(this.components)) {
      if (comp.enabled && comp.fixedUpdate) {
        comp.fixedUpdate(dt);
      }
    }
  }

  lateUpdate(dt) {
    for (const comp of Object.values(this.components)) {
      if (comp.enabled && comp.lateUpdate) {
        comp.lateUpdate(dt);
      }
    }
  }

  /** Destroys this entity AND all of its children (like Unity). */
  destroy() {
    if (this._destroyed) return;

    // children first, while the parent link is still intact
    for (const child of this._children.slice()) {
      child.destroy();
    }

    for (const comp of Object.values(this.components)) {
      if (comp.enabled && comp.onDestroy) {
        comp.onDestroy();
      }
    }

    // unlink from the parent so it never holds a dead child
    if (this._parent) {
      const i = this._parent._children.indexOf(this);
      if (i !== -1) this._parent._children.splice(i, 1);
      this._parent = null;
    }

    this._destroyed = true;
  }

  render(obj) {
    if (!this.activeInHierarchy) return;
    for (const comp of Object.values(this.components)) {
      if (comp.render) comp.render(obj);
    }
  }

  hasTag(tag) {
    return this.tag === tag;
  }

  isLayer(layer) {
    return this.layer === layer;
  }

  reset() {
    // New id so stale references to the old (destroyed) entity can never
    // resolve to this recycled one.
    this.id = Entity._nextId++;

    this.name = "Entity";
    this.tag = "Untagged";
    this.active = true;
    this.started = false;
    this.layer = 0;
    this.zIndex = 0;
    this._destroyed = false;

    this._parent = null;
    this._children = [];

    this.components = {};
    this._componentCache = Object.create(null);
  }
}