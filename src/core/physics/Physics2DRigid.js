import { PhysicsEngine } from "./PhysicsEngine.js";

/**
 * Physics2DRigid — version 1: AABB colliders + rigid-body dynamics.
 *
 *  • angularVelocity / angularDrag / torque / inertia / freezeRotation
 *      (rotation is integrated and written to the transform; colliders stay AABB,
 *       so a spinning object keeps an axis-aligned box. Use Physics2DOBB for that.)
 *  • friction + bounciness from the collider (friction: sqrt(a*b), bounce: max(a,b))
 *  • collisionDetection "discrete" | "continuous"
 *      continuous = swept (time-of-impact) test, so fast bodies cannot tunnel
 *  • real momentum exchange: impulses use both masses AND both velocities, so a
 *      fast / heavy body pushes the other one along instead of just stopping
 *
 * Works with RigidbodyComponent / ColliderComponent too — missing fields use defaults.
 */
export class Physics2DRigid extends PhysicsEngine {
    constructor() {
        super();
        this._grid = new Map();
        this.usesOBB = false; // debug draw: are colliders rotated boxes in this engine?
        this._gridCellSize = 128;

        this.solverIterations = 3;
        this.skin = 0.0001;
        this.restitutionThreshold = 100; // px/s — slower impacts never bounce (stops jitter)
        this.maxSweepIterations = 4;     // slide steps per continuous body
        this.contactGap = 1;             // px — closer than this to a movable body = "touching"
        this.defaultFriction = 0.4;

        this._items = [];
        this._touched = new Map();
    }

    init(scene) {}

    // ───────────────────────── step ─────────────────────────

    step(scene, dt) {
        const gravity = scene.game?.config?.gravity2D ?? 980;
        const scale = scene.game?.loop?.timeScale ?? 1;
        const unscaledDt = scale > 0 ? dt / scale : dt;

        // 1) forces → velocity, torque → angular velocity
        const bodies = [];
        for (const rb of scene._rigidbodies) {
            rb._mx = 0; rb._my = 0; rb._dx = 0; rb._dy = 0; rb._moved = false;
            if (rb.angularVelocity === undefined) rb.angularVelocity = 0;
            if (rb.torque === undefined) rb.torque = 0;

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
            const col = rb.entity.getComponent("collider");

            // rotation
            if (rb.freezeRotation) {
                rb.angularVelocity = 0;
            } else {
                const I = this._inertia(rb, col, t);
                rb.angularVelocity += (rb.torque / I) * bodyDt;
                rb.angularVelocity *= Math.max(0, 1 - (rb.angularDrag ?? 0.05) * bodyDt);
            }
            rb.torque = 0;

            if (rb.angularVelocity !== 0) this._rotate(t, rb.angularVelocity * bodyDt);

            rb._dx = rb.velocity.x * bodyDt;
            rb._dy = rb.velocity.y * bodyDt;
            bodies.push({ rb, t, col, dt: bodyDt });
        }

        this._buildItems(scene);
        this._touched.clear();

        // 2) move: discrete = straight move, continuous = swept move
        for (const b of bodies) {
            if (b.rb.collisionDetection === "continuous" && b.col && !b.col.isTrigger) {
                this._sweepMove(b);
            } else {
                b.rb._mx = b.rb._dx;
                b.rb._my = b.rb._dy;
                this._translate(b.t, b.rb._dx, b.rb._dy);
            }
            b.rb._moved = true; // from now on this body is where it will be this step
        }

        // 3) overlap resolution + impulses
        this._collide();

        // 4) events once per pair
        for (const e of this._touched.values()) {
            scene._dispatchCollisionEvents(e.a, e.b, e.trigger);
        }
    }

    // ───────────────────────── forces API ─────────────────────────

    /** addForce(rb, x, y, mode)  — the old (rb,x,y,z,mode) call also works. */
    addForce(rb, x, y, a, b) {
        const mode = typeof a === "string" ? a : (b ?? "force");
        if (mode === "impulse") {
            rb.velocity.x += x / rb.mass;
            rb.velocity.y += y / rb.mass;
        } else {
            rb.force.x += x;
            rb.force.y += y;
        }
    }

    addTorque(rb, amount, mode = "force") {
        if (mode === "impulse") {
            const t = rb.entity?.getComponent("transform");
            const I = this._inertia(rb, rb.entity?.getComponent("collider"), t);
            rb.angularVelocity = (rb.angularVelocity || 0) + amount / I;
        } else {
            rb.torque = (rb.torque || 0) + amount;
        }
    }

    addForceAtPosition(rb, fx, fy, px, py, mode = "force") {
        const t = rb.entity?.getComponent("transform");
        const p = t ? this._pos(t) : { x: 0, y: 0 };
        this.addForce(rb, fx, fy, mode);
        this.addTorque(rb, (px - p.x) * fy - (py - p.y) * fx, mode);
    }

    // ───────────────────────── items ─────────────────────────

    _buildItems(scene) {
        const items = this._items;
        items.length = 0;
        for (const c of scene._colliders) {
            const e = c.entity;
            if (!e || e._destroyed || !this._isActive(e) || !c.transform) continue;

            const rb = e.getComponent("rigidbody") || e.getComponent("rigidbody2d");
            const b = c.bounds;
            items.push({
                c, e, rb,
                dynamic: !!rb && !rb.isKinematic && rb.mass > 0,
                friction: c.friction ?? this.defaultFriction,
                bounce: c.bounciness ?? 0,
                // centre BEFORE this step's movement — tells us which side we came from
                pcx: b.x + b.width / 2 - (rb?._mx || 0),
                pcy: b.y + b.height / 2 - (rb?._my || 0),
            });
        }
    }

    // ───────────────────────── continuous (swept) ─────────────────────────

    _sweepMove(b) {
        const A = this._items.find((it) => it.c === b.col);
        if (!A) {
            this._translate(b.t, b.rb._dx, b.rb._dy);
            return;
        }

        const total = Math.hypot(b.rb._dx, b.rb._dy);
        let remX = b.rb._dx, remY = b.rb._dy;
        let movedX = 0, movedY = 0;

        for (let iter = 0; iter < this.maxSweepIterations; iter++) {
            const remLen = Math.hypot(remX, remY);
            if (remLen < 1e-9) break;
            const frac = total > 0 ? remLen / total : 0;

            const ba = A.c.bounds;
            let best = null;

            for (const O of this._items) {
                if (O === A || O.e === A.e || O.c.isTrigger) continue;

                const bb = O.c.bounds;
                // relative motion: a body that has NOT moved yet will still move this step.
                // One that already moved is where it will end up, so it counts as still —
                // subtracting its motion again was the cause of the push-jitter.
                const pending = O.rb && !O.rb._moved;
                const rx = remX - (pending ? O.rb._dx : 0) * frac;
                const ry = remY - (pending ? O.rb._dy : 0) * frac;
                const hit = this._toi(ba, bb, rx, ry);
                if (!hit) continue;

                // Already touching another MOVABLE body (pushing a box): don't stop dead
                // against it — the overlap pass shares the push by mass. Only a real
                // future impact (a gap that closes this step) is swept.
                if (O.dynamic && hit.t * Math.hypot(rx, ry) < this.contactGap) continue;

                if (!best || hit.t < best.t) best = { ...hit, O };
            }

            if (!best) {
                this._translate(b.t, remX, remY);
                movedX += remX; movedY += remY;
                break;
            }

            // advance to the moment of impact
            const mx = remX * best.t + best.nx * this.skin * -1;
            const my = remY * best.t + best.ny * this.skin * -1;
            this._translate(b.t, mx, my);
            movedX += mx; movedY += my;

            // standing on something?
            if (best.ny > 0.5 && b.rb.velocity.y >= 0) b.rb.isGrounded = true;

            this._impulse(A, best.O, best.nx, best.ny);

            // slide: keep the part of the remaining move that is NOT into the surface
            remX *= 1 - best.t;
            remY *= 1 - best.t;
            const into = remX * best.nx + remY * best.ny;
            if (into > 0) { remX -= into * best.nx; remY -= into * best.ny; }
        }

        b.rb._mx = movedX;
        b.rb._my = movedY;
    }

    /**
     * Swept AABB: box `a` moving by (rx, ry) against static box `b`.
     * Returns { t, nx, ny } (normal points from a toward b) or null.
     * Already-overlapping boxes return null — the overlap pass deals with those.
     */
    _toi(a, b, rx, ry) {
        const EPS = 0.01;
        let txIn, txOut, tyIn, tyOut;

        if (rx > 0) {
            txIn = (b.x - (a.x + a.width)) / rx;
            txOut = ((b.x + b.width) - a.x) / rx;
        } else if (rx < 0) {
            txIn = ((b.x + b.width) - a.x) / rx;
            txOut = (b.x - (a.x + a.width)) / rx;
        } else {
            if (a.x + a.width <= b.x || a.x >= b.x + b.width) return null;
            txIn = -Infinity; txOut = Infinity;
        }

        if (ry > 0) {
            tyIn = (b.y - (a.y + a.height)) / ry;
            tyOut = ((b.y + b.height) - a.y) / ry;
        } else if (ry < 0) {
            tyIn = ((b.y + b.height) - a.y) / ry;
            tyOut = (b.y - (a.y + a.height)) / ry;
        } else {
            if (a.y + a.height <= b.y || a.y >= b.y + b.height) return null;
            tyIn = -Infinity; tyOut = Infinity;
        }

        const tIn = Math.max(txIn, tyIn);
        const tOut = Math.min(txOut, tyOut);
        if (tIn > tOut || tIn >= 1 || tOut <= 0) return null;

        // entry time negative beyond tolerance → already overlapping
        const len = Math.hypot(rx, ry) || 1;
        if (tIn * len < -EPS) return null;

        if (txIn > tyIn) return { t: Math.max(0, tIn), nx: rx > 0 ? 1 : -1, ny: 0 };
        return { t: Math.max(0, tIn), nx: 0, ny: ry > 0 ? 1 : -1 };
    }

    // ───────────────────────── overlap resolution ─────────────────────────

    _collide() {
        const items = this._items;
        this._grid.clear();
        for (let i = 0; i < items.length; i++) this._insert(i, items[i].c.bounds);

        const seen = new Set();
        const n = items.length;
        const pairs = [];

        for (const cell of this._grid.values()) {
            for (let a = 0; a < cell.length; a++) {
                for (let b = a + 1; b < cell.length; b++) {
                    let i = cell[a], j = cell[b];
                    if (i > j) { const t = i; i = j; j = t; }
                    const key = i * n + j;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    pairs.push(i, j);
                }
            }
        }

        for (let pass = 0; pass < this.solverIterations; pass++) {
            let moved = false;
            for (let p = 0; p < pairs.length; p += 2) {
                if (this._resolvePair(items[pairs[p]], items[pairs[p + 1]], pass === 0) === 2) moved = true;
            }
            if (!moved) break;
        }
    }

    /** 0 = no overlap, 1 = overlap (nothing moved), 2 = overlap + pushed out. */
    _resolvePair(A, B, record) {
        const ba = A.c.bounds;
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

        // the heavier body moves less (static = infinite mass)
        let fa = 0, fb = 0;
        if (A.dynamic && B.dynamic) {
            const ia = 1 / A.rb.mass, ib = 1 / B.rb.mass;
            fa = ia / (ia + ib);
            fb = ib / (ia + ib);
        } else if (A.dynamic) fa = 1;
        else fb = 1;

        const ax = ba.x + ba.width / 2, ay = ba.y + ba.height / 2;
        const bx = bb.x + bb.width / 2, by = bb.y + bb.height / 2;

        // which axis did the overlap come from? use the previous positions
        const gapX = Math.abs(A.pcx - B.pcx) - (ba.width + bb.width) / 2;
        const gapY = Math.abs(A.pcy - B.pcy) - (ba.height + bb.height) / 2;
        const sepX = gapX >= -0.01;
        const sepY = gapY >= -0.01;

        let horizontal;
        if (sepX && !sepY) horizontal = true;
        else if (sepY && !sepX) horizontal = false;
        else horizontal = ox < oy;

        // n points from A toward B
        let nx = 0, ny = 0, depth;
        if (horizontal) { nx = ax < bx ? 1 : -1; depth = ox; }
        else { ny = ay < by ? 1 : -1; depth = oy + this.skin; }

        if (fa) this._translate(A.c.transform, -nx * (depth * fa + (horizontal ? this.skin : 0)), -ny * depth * fa);
        if (fb) this._translate(B.c.transform, nx * (depth * fb + (horizontal ? this.skin : 0)), ny * depth * fb);

        // grounded: standing on top of something while not moving up
        if (A.dynamic && ny > 0 && A.rb.velocity.y >= 0) A.rb.isGrounded = true;
        if (B.dynamic && ny < 0 && B.rb.velocity.y >= 0) B.rb.isGrounded = true;

        this._impulse(A, B, nx, ny);
        return 2;
    }

    /**
     * Collision response along normal n (pointing A → B).
     * Uses BOTH bodies' velocities and masses → momentum is exchanged.
     */
    _impulse(A, B, nx, ny) {
        const ia = A.dynamic ? 1 / A.rb.mass : 0;
        const ib = B.dynamic ? 1 / B.rb.mass : 0;
        const sum = ia + ib;
        if (sum === 0) return;

        const va = A.dynamic ? A.rb.velocity : null;
        const vb = B.dynamic ? B.rb.velocity : null;

        let rvx = (vb ? vb.x : 0) - (va ? va.x : 0);
        let rvy = (vb ? vb.y : 0) - (va ? va.y : 0);
        const vn = rvx * nx + rvy * ny;
        if (vn >= 0) return; // already separating

        let e = Math.max(A.bounce, B.bounce);
        if (-vn < this.restitutionThreshold) e = 0;

        const j = (-(1 + e) * vn) / sum;
        if (va) { va.x -= j * ia * nx; va.y -= j * ia * ny; }
        if (vb) { vb.x += j * ib * nx; vb.y += j * ib * ny; }

        // friction (Coulomb: limited by mu * normal impulse)
        rvx = (vb ? vb.x : 0) - (va ? va.x : 0);
        rvy = (vb ? vb.y : 0) - (va ? va.y : 0);
        const dn = rvx * nx + rvy * ny;
        let tx = rvx - dn * nx;
        let ty = rvy - dn * ny;
        const tl = Math.hypot(tx, ty);
        if (tl < 1e-6) return;
        tx /= tl; ty /= tl;

        const mu = Math.sqrt(A.friction * B.friction);
        let jt = -(rvx * tx + rvy * ty) / sum;
        const maxJt = mu * j;
        if (jt > maxJt) jt = maxJt;
        else if (jt < -maxJt) jt = -maxJt;

        if (va) { va.x -= jt * ia * tx; va.y -= jt * ia * ty; }
        if (vb) { vb.x += jt * ib * tx; vb.y += jt * ib * ty; }
    }

    // ───────────────────────── helpers ─────────────────────────

    _inertia(rb, col, t) {
        if (typeof rb.inertia === "number" && rb.inertia > 0) return rb.inertia;
        let w = 50, h = 50;
        if (col) {
            const ws = t?.worldScale ?? { x: 1, y: 1 };
            w = col.width * Math.abs(ws.x);
            h = col.height * Math.abs(ws.y);
        }
        return Math.max((rb.mass * (w * w + h * h)) / 12, 1e-6);
    }

    _pos(t) {
        return t.worldPosition ?? t.position;
    }

    _rotate(t, dAngle) {
        if (typeof t.setWorldRotation === "function" && t.worldRotation) {
            const r = t.worldRotation;
            t.setWorldRotation(r.x, r.y, r.z + dAngle);
        } else {
            t.rotation.z += dAngle;
            t.markDirty?.();
        }
    }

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
        this._touched.clear();
    }
}