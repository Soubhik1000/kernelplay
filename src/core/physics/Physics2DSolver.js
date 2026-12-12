import { PhysicsEngine } from "./PhysicsEngine.js";

/**
 * Physics2DSolver — drop-in replacement for Physics2D.
 *
 * Fixes:
 *  1. Only DYNAMIC bodies (rigidbody, not kinematic) are ever pushed out.
 *     The old engine always moved collider "A" of a pair, and A was whichever
 *     collider was added to the scene first — so a platform added before the
 *     player got pushed down by the player.
 *  2. Rigidbody lookup is done fresh every step (both "rigidbody" and
 *     "rigidbody2d"), never cached, so component add order does not matter.
 *  3. Bounds are re-read after every push (the old code used stale bounds).
 *  4. Each pair is resolved once (the old code resolved it once per grid cell).
 *  5. Fast bodies are sub-stepped so they cannot tunnel through thin platforms,
 *     and several solver passes keep stacks stable.
 *  6. Velocity is only cancelled when it points INTO the surface.
 *  7. Push-out is applied in WORLD space (works for child colliders).
 */
export class Physics2DSolver extends PhysicsEngine {
    constructor() {
        super();
        this._grid = new Map();
        this._gridCellSize = 128;

        this.maxSubSteps = 8;      // upper limit for anti-tunnelling sub-steps
        this.solverIterations = 3; // push-out passes per sub-step
        this.skin = 0.0001;        // tiny gap kept after resolving vertically

        this._items = [];          // reused per sub-step
        this._pairs = [];
        this._touched = new Map(); // pairs that overlapped this step (for events)
    }

    init(scene) {}

    // ───────────────────────── step ─────────────────────────

    step(scene, dt) {
        const gravity = scene.game?.config?.gravity2D ?? 980;
        const scale = scene.game?.loop?.timeScale ?? 1;
        const unscaledDt = scale > 0 ? dt / scale : dt;

        // 1) forces → velocity (once per step)
        const bodies = [];
        let steps = 1;

        for (const rb of scene._rigidbodies) {
            rb._mx = 0; // movement applied this sub-step (used to find the previous position)
            rb._my = 0;

            // mass <= 0 (or NaN) = immovable, like a kinematic body. Dividing by 0 used to
            // give NaN, which broke the sub-step count and froze EVERY body.
            if (rb.isKinematic || !(rb.mass > 0) || !rb.entity || !this._isActive(rb.entity)) continue;

            let bodyDt = dt;
            if (rb.ignoreTimeScale) bodyDt = unscaledDt;
            else if (typeof rb.timeScale === "number") bodyDt = unscaledDt * Math.max(0, rb.timeScale);
            if (bodyDt <= 0) continue;

            rb.isGrounded = false;

            if (rb.useGravity) rb.force.y += gravity * rb.gravityScale * rb.mass;

            rb.velocity.x += (rb.force.x / rb.mass) * bodyDt;
            rb.velocity.y += (rb.force.y / rb.mass) * bodyDt;

            const drag = Math.max(0, 1 - rb.drag * bodyDt);
            rb.velocity.x *= drag;
            rb.velocity.y *= drag;

            rb.force.x = 0;
            rb.force.y = 0;

            const t = rb.entity.getComponent("transform");
            if (!t) continue;

            bodies.push({ rb, t, dt: bodyDt });

            // how many sub-steps does this body need so it never moves more than
            // half of its own size in one go?
            const col = rb.entity.getComponent("collider");
            if (col) {
                const b = col.bounds;
                const half = Math.max(1, Math.min(b.width, b.height) * 0.5);
                const move = Math.hypot(rb.velocity.x, rb.velocity.y) * bodyDt;
                const need = Math.ceil(move / half);
                if (Number.isFinite(need)) steps = Math.max(steps, need);
            }
        }

        steps = Math.min(steps, this.maxSubSteps);
        this._touched.clear();

        // 2) integrate + collide, `steps` times
        for (let s = 0; s < steps; s++) {
            for (const b of bodies) {
                const mx = b.rb.velocity.x * (b.dt / steps);
                const my = b.rb.velocity.y * (b.dt / steps);
                b.rb._mx = mx;
                b.rb._my = my;
                this._translate(b.t, mx, my);
            }
            this._collide(scene);
        }

        // 3) events — once per pair per step
        for (const e of this._touched.values()) {
            scene._dispatchCollisionEvents(e.a, e.b, e.trigger);
        }
    }

    addForce(rb, x, y, mode = "force") {
        if (mode === "impulse") {
            rb.velocity.x += x / rb.mass;
            rb.velocity.y += y / rb.mass;
        } else {
            rb.force.x += x;
            rb.force.y += y;
        }
    }

    // ───────────────────────── collision ─────────────────────────

    _collide(scene) {
        const items = this._items;
        items.length = 0;

        // classify every collider fresh — nothing is cached on the components
        for (const c of scene._colliders) {
            const e = c.entity;
            if (!e || e._destroyed || !this._isActive(e) || !c.transform) continue;

            const rb = e.getComponent("rigidbody") || e.getComponent("rigidbody2d");
            const b = c.bounds;
            items.push({
                c,
                e,
                rb,
                dynamic: !!rb && !rb.isKinematic && rb.mass > 0,
                // centre BEFORE this sub-step's movement — tells us which side we came from
                pcx: b.x + b.width / 2 - (rb?._mx || 0),
                pcy: b.y + b.height / 2 - (rb?._my || 0),
            });
        }

        // broad phase
        this._grid.clear();
        for (let i = 0; i < items.length; i++) this._insert(i, items[i].c.bounds);

        // unique candidate pairs
        const pairs = this._pairs;
        pairs.length = 0;
        const seen = new Set();
        const n = items.length;

        for (const cell of this._grid.values()) {
            for (let a = 0; a < cell.length; a++) {
                for (let b = a + 1; b < cell.length; b++) {
                    let i = cell[a], j = cell[b];
                    if (i > j) { const t = i; i = j; j = t; }
                    const key = i * n + j;
                    if (seen.has(key)) continue;
                    seen.add(key);

                    // two things that can't move never need resolving; only events
                    pairs.push(i, j);
                }
            }
        }

        // narrow phase + resolve (several passes so stacks settle)
        for (let pass = 0; pass < this.solverIterations; pass++) {
            let moved = false;
            for (let p = 0; p < pairs.length; p += 2) {
                const hit = this._resolvePair(items[pairs[p]], items[pairs[p + 1]], pass === 0);
                if (hit === 2) moved = true;
            }
            if (!moved) break;
        }
    }

    /**
     * Returns 0 = no overlap, 1 = overlap (nothing moved), 2 = overlap + pushed out.
     */
    _resolvePair(A, B, record) {
        const ba = A.c.bounds; // re-read each time → always current
        const bb = B.c.bounds;

        const ox = Math.min(ba.x + ba.width, bb.x + bb.width) - Math.max(ba.x, bb.x);
        if (ox <= 0) return 0;
        const oy = Math.min(ba.y + ba.height, bb.y + bb.height) - Math.max(ba.y, bb.y);
        if (oy <= 0) return 0;

        const trigger = A.c.isTrigger || B.c.isTrigger;

        if (record) {
            const ia = A.e.id, ib = B.e.id;
            const key = ia < ib ? ia + "|" + ib : ib + "|" + ia;
            if (!this._touched.has(key)) this._touched.set(key, { a: A.e, b: B.e, trigger });
        }

        if (trigger || (!A.dynamic && !B.dynamic)) return 1;

        // who moves, and how much of the correction each one takes
        // split by inverse mass: the heavier body moves less (static = infinite mass)
        let fa = 0, fb = 0;
        if (A.dynamic && B.dynamic) {
            const ia = 1 / Math.max(A.rb.mass, 1e-6);
            const ib = 1 / Math.max(B.rb.mass, 1e-6);
            fa = ia / (ia + ib);
            fb = ib / (ia + ib);
        } else if (A.dynamic) {
            fa = 1;
        } else {
            fb = 1;
        }

        const ax = ba.x + ba.width / 2, ay = ba.y + ba.height / 2;
        const bx = bb.x + bb.width / 2, by = bb.y + bb.height / 2;

        // Which axis did the overlap come from? Look at the PREVIOUS positions:
        // if they were already separated on X, the hit is horizontal (a wall); if separated
        // on Y, it is vertical (floor / ceiling). Only when that is unclear (corner, or
        // already overlapping) fall back to the smallest overlap. This stops wall seams and
        // corners being treated as floors.
        const gapX = Math.abs(A.pcx - B.pcx) - (ba.width + bb.width) / 2;
        const gapY = Math.abs(A.pcy - B.pcy) - (ba.height + bb.height) / 2;
        const sepX = gapX >= -0.01;
        const sepY = gapY >= -0.01;

        let horizontal;
        if (sepX && !sepY) horizontal = true;
        else if (sepY && !sepX) horizontal = false;
        else horizontal = ox < oy;

        if (horizontal) {
            // horizontal: A is pushed away from B
            const dirA = ax < bx ? -1 : 1;
            if (fa) this._pushX(A, dirA * (ox * fa + this.skin), dirA);
            if (fb) this._pushX(B, -dirA * (ox * fb + this.skin), -dirA);
        } else {
            const dirA = ay < by ? -1 : 1; // -1 = A pushed up (A is standing on B)
            if (fa) this._pushY(A, dirA * (oy * fa + this.skin), dirA);
            if (fb) this._pushY(B, -dirA * (oy * fb + this.skin), -dirA);
        }
        return 2;
    }

    _pushX(item, amount, dir) {
        this._translate(item.c.transform, amount, 0);
        const v = item.rb.velocity;
        if (v.x * dir < 0) v.x = 0; // only cancel motion INTO the wall
    }

    _pushY(item, amount, dir) {
        this._translate(item.c.transform, 0, amount);
        const rb = item.rb;
        // pushed upward while not moving up → standing on something
        if (dir < 0 && rb.velocity.y >= 0) rb.isGrounded = true;
        if (rb.velocity.y * dir < 0) rb.velocity.y = 0;
    }

    // ───────────────────────── helpers ─────────────────────────

    /** Move in WORLD space so child colliders under rotated/scaled parents work too. */
    _translate(t, dx, dy) {
        if (dx === 0 && dy === 0) return;
        if (typeof t.setWorldPosition === "function" && t.worldPosition) {
            const w = t.worldPosition;
            t.setWorldPosition(w.x + dx, w.y + dy);
        } else {
            t.position.x += dx;
            t.position.y += dy;
            t.markDirty?.();
        }
    }

    _isActive(entity) {
        return entity.activeInHierarchy ?? entity.active;
    }

    _insert(index, bounds) {
        const size = this._gridCellSize;
        const minX = Math.floor(bounds.x / size);
        const minY = Math.floor(bounds.y / size);
        const maxX = Math.floor((bounds.x + bounds.width) / size);
        const maxY = Math.floor((bounds.y + bounds.height) / size);

        for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
                const key = ((x & 0xffff) << 16) | (y & 0xffff);
                let cell = this._grid.get(key);
                if (!cell) this._grid.set(key, (cell = []));
                cell.push(index);
            }
        }
    }

    destroy() {
        this._grid.clear();
        this._items.length = 0;
        this._pairs.length = 0;
        this._touched.clear();
    }
}