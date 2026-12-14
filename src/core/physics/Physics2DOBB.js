import { PhysicsEngine } from "./PhysicsEngine.js";
import { collide, makeWorldShape, updateWorldShape } from "./ShapeCollision2D.js";

/**
 * Physics2DOBB — version 2: oriented boxes + full rigid-body dynamics.
 *
 * Everything in Physics2DRigid (angular velocity / drag / torque / inertia / freeze
 * rotation, collider friction + bounciness, CCD mode, momentum exchange) PLUS:
 *
 *  • OBB collision (SAT). Colliders rotate with the entity's world rotation.
 *  • Contact manifolds (up to 2 points per pair) solved with sequential impulses +
 *    warm starting, so stacks and resting boxes stay put.
 *  • Toppling: a contact pushes at the contact POINT, not the centre. A box hanging
 *    over a ledge with its centre of mass past the edge gets a torque from gravity
 *    and tips off. `rigidbody.centerOfMass` moves where that balance point is.
 *  • collisionDetection "continuous" bodies drive sub-stepping (the whole world is
 *    stepped in smaller slices) so they can't tunnel.
 *
 * Notes
 *  - Kinematic and mass-0 bodies are immovable; move them from scripts.
 *  - Use `freezeRotation: true` on a platformer player or it will tip over.
 *  - Positions are written back to the transform once per step.
 *
 * Shapes: ShapeColliderComponent adds circle / capsule / polygon (convex or concave) /
 * edge colliders. Plain boxes (ColliderPlusComponent, or ShapeCollider "box") keep the
 * fast box-vs-box path. Everything else goes through ShapeCollision2D.
 */

const REL_TOL = 0.95;
const ABS_TOL = 0.01;

export class Physics2DOBB extends PhysicsEngine {
    constructor() {
        super();
        this._grid = new Map();
        this.usesOBB = true; // debug draw: are colliders rotated boxes in this engine?
        this._gridCellSize = 128;

        this.solverIterations = 10;
        this.maxSubSteps = 16;        // cap for continuous-detection slicing
        this.positionCorrection = 0.6; // share of overlap removed per slice (0..1)
        this.slop = 0.5;              // px of overlap that is tolerated (stops jitter)
        this.restitutionThreshold = 100;
        this.warmStarting = true;
        this.matchDistance = 4;       // px — contact matching between frames
        this.groundNormalY = 0.7;     // contact normal steeper than this counts as ground
        this.defaultFriction = 0.4;

        this._arbiters = new Map();
        this._touched = new Map();
        this._stamp = 0;
        this._m = { nx: 0, ny: 0, pts: [] }; // manifold scratch
        this._m2 = { nx: 0, ny: 0, pts: [] };
        this._rs = 0; // bumped every sub-step (lazy per-item caches)
    }

    init(scene) {}

    // ───────────────────────── forces API ─────────────────────────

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
            rb.angularVelocity = (rb.angularVelocity || 0) + amount * this._invInertiaOf(rb);
        } else {
            rb.torque = (rb.torque || 0) + amount;
        }
    }

    addForceAtPosition(rb, fx, fy, px, py, mode = "force") {
        const t = rb.entity?.getComponent("transform");
        if (!t) return;
        const p = t.worldPosition ?? t.position;
        const ang = t.worldRotation?.z ?? t.rotation?.z ?? 0;
        const c = Math.cos(ang), s = Math.sin(ang);
        const com = rb.centerOfMass ?? { x: 0, y: 0 };
        const cx = p.x + c * com.x - s * com.y;
        const cy = p.y + s * com.x + c * com.y;
        this.addForce(rb, fx, fy, mode);
        this.addTorque(rb, (px - cx) * fy - (py - cy) * fx, mode);
    }

    _invInertiaOf(rb) {
        const col = rb.entity?.getComponent("collider");
        const t = rb.entity?.getComponent("transform");
        if (!col || !t) return 1 / Math.max(rb.inertia || 1, 1e-6);
        const ws = t.worldScale ?? { x: 1, y: 1 };
        const sd = col.getShapeData ? col.getShapeData(Math.abs(ws.x), Math.abs(ws.y)) : null;
        if (sd && !sd.fast) return 1 / this._inertiaShape(rb, sd);
        if (sd) return 1 / this._inertia(rb, sd.hx * 2, sd.hy * 2);
        return 1 / this._inertia(rb, col.width * Math.abs(ws.x), col.height * Math.abs(ws.y));
    }

    _inertia(rb, w, h) {
        if (typeof rb.inertia === "number" && rb.inertia > 0) return rb.inertia;
        const c = rb.centerOfMass ?? { x: 0, y: 0 };
        // box about its centre + parallel-axis term for an off-centre centre of mass
        return Math.max((rb.mass * (w * w + h * h)) / 12 + rb.mass * (c.x * c.x + c.y * c.y), 1e-6);
    }

    /** Moment of inertia for a ShapeCollider: circle exact, everything else from its bounding box. */
    _inertiaShape(rb, sd) {
        if (typeof rb.inertia === "number" && rb.inertia > 0) return rb.inertia;
        const base = sd.type === "circle"
            ? (sd.radius * sd.radius) / 2
            : (sd.size.w * sd.size.w + sd.size.h * sd.size.h) / 12;
        const c = rb.centerOfMass ?? { x: 0, y: 0 };
        const dx = c.x - sd.centroid.x, dy = c.y - sd.centroid.y; // parallel-axis term
        return Math.max(rb.mass * (base + dx * dx + dy * dy), 1e-6);
    }

    // ───────────────────────── step ─────────────────────────

    step(scene, dt) {
        const gravity = scene.game?.config?.gravity2D ?? 980;
        const scale = scene.game?.loop?.timeScale ?? 1;
        const unscaledDt = scale > 0 ? dt / scale : dt;

        const items = this._gather(scene, dt, unscaledDt);
        this._touched.clear();

        // continuous bodies decide how finely we slice this step
        let steps = 1;
        for (const it of items) {
            if (!it.dyn || it.rb.collisionDetection !== "continuous") continue;
            const move = (Math.hypot(it.vx, it.vy) + Math.abs(it.w) * Math.hypot(it.hx, it.hy)) * dt * it.tsf;
            const need = Math.ceil(move / Math.max(Math.min(it.hx, it.hy), 1));
            if (Number.isFinite(need)) steps = Math.max(steps, need);
        }
        steps = Math.min(steps, this.maxSubSteps);
        const sub = dt / steps;

        for (const it of items) if (it.dyn) it.rb.isGrounded = false;

        for (let s = 0; s < steps; s++) this._substep(items, sub, gravity);

        this._writeBack(items);

        for (const e of this._touched.values()) {
            scene._dispatchCollisionEvents(e.a, e.b, e.trigger);
        }
    }

    // ── read everything we need from the scene ──

    _gather(scene, dt, unscaledDt) {
        const items = [];

        for (const c of scene._colliders) {
            const e = c.entity;
            if (!e || e._destroyed || !(e.activeInHierarchy ?? e.active)) continue;
            const t = e.getComponent("transform");
            if (!t) continue;

            const rb = e.getComponent("rigidbody") || e.getComponent("rigidbody2d");

            // per-body time scale (same rules as the other engines)
            let tsf = 1;
            if (rb) {
                if (rb.ignoreTimeScale) tsf = dt > 0 ? unscaledDt / dt : 1;
                else if (typeof rb.timeScale === "number") tsf = dt > 0 ? (unscaledDt * Math.max(0, rb.timeScale)) / dt : 1;
            }

            const dyn = !!rb && !rb.isKinematic && rb.mass > 0 && tsf > 0;

            const wp = t.worldPosition ?? t.position;
            const ws = t.worldScale ?? t.scale ?? { x: 1, y: 1 };
            const ang = t.worldRotation?.z ?? t.rotation?.z ?? 0;

            // ShapeCollider → shape data; plain colliders → a box
            const sd = c.getShapeData ? c.getShapeData(Math.abs(ws.x), Math.abs(ws.y)) : null;
            const general = !!sd && !sd.fast;
            let hx, hy;
            if (!sd) { hx = (c.width * Math.abs(ws.x)) / 2; hy = (c.height * Math.abs(ws.y)) / 2; }
            else if (sd.fast) { hx = sd.hx; hy = sd.hy; }
            else { hx = (sd.maxX - sd.minX) / 2; hy = (sd.maxY - sd.minY) / 2; }

            if (general && c._wsFor !== sd) {
                c._ws = sd.shapes.map(makeWorldShape); // cached on the collider, rebuilt only if the shape changed
                c._wsFor = sd;
            }

            const com = rb?.centerOfMass ?? { x: 0, y: 0 };
            const cs = Math.cos(ang), sn = Math.sin(ang);

            const it = {
                c, e, t, rb, dyn, tsf,
                trigger: !!c.isTrigger,
                fric: c.friction ?? this.defaultFriction,
                bounce: c.bounciness ?? 0,
                hx, hy,
                kind: general ? "shapes" : "box",
                local: general ? sd.shapes : null,
                ws: general ? c._ws : null,
                boxWs: null, boxStamp: -1,
                comx: com.x, comy: com.y,
                // body state (px,py = CENTRE OF MASS)
                px: wp.x + cs * com.x - sn * com.y,
                py: wp.y + sn * com.x + cs * com.y,
                ang,
                vx: 0, vy: 0, w: 0,
                invM: 0, invI: 0,
                // geometry, refreshed every sub-step
                cx: wp.x, cy: wp.y,
                ax: 0, ay: 0, bx: 0, by: 0, // box axes: a = (cos, sin), b = (-sin, cos)
                minX: 0, minY: 0, maxX: 0, maxY: 0,
                startX: wp.x, startY: wp.y, startAng: ang,
            };

            if (dyn) {
                it.vx = rb.velocity.x;
                it.vy = rb.velocity.y;
                if (rb.angularVelocity === undefined) rb.angularVelocity = 0;
                if (rb.torque === undefined) rb.torque = 0;
                it.invM = 1 / rb.mass;
                if (rb.freezeRotation) {
                    it.invI = 0;
                    it.w = 0;
                } else {
                    it.invI = 1 / (general ? this._inertiaShape(rb, sd) : this._inertia(rb, hx * 2, hy * 2));
                    it.w = rb.angularVelocity;
                }
            }

            items.push(it);
        }
        return items;
    }

    // ── one slice of the simulation ──

    _substep(items, dt, gravity) {
        // 1) forces
        for (const it of items) {
            if (!it.dyn) continue;
            const rb = it.rb;
            const di = dt * it.tsf;

            if (rb.useGravity) it.vy += gravity * rb.gravityScale * di;
            it.vx += rb.force.x * it.invM * di;
            it.vy += rb.force.y * it.invM * di;

            const drag = Math.max(0, 1 - rb.drag * di);
            it.vx *= drag;
            it.vy *= drag;

            if (it.invI > 0) {
                it.w += (rb.torque || 0) * it.invI * di;
                it.w *= Math.max(0, 1 - (rb.angularDrag ?? 0.05) * di);
            }
        }

        // 2) geometry + broad phase
        this._rs++;
        this._grid.clear();
        for (let i = 0; i < items.length; i++) {
            this._refresh(items[i]);
            this._insert(i, items[i]);
        }

        // 3) narrow phase → arbiters (with warm start data carried over)
        this._stamp++;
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
                    this._pair(items[i], items[j]);
                }
            }
        }

        // drop arbiters that were not touched this slice
        for (const [k, arb] of this._arbiters) {
            if (arb.stamp !== this._stamp) this._arbiters.delete(k);
        }

        // 4) solve contacts
        const live = [];
        for (const arb of this._arbiters.values()) live.push(arb);

        const invDt = 1 / dt;
        for (const arb of live) this._preStep(arb, invDt);
        for (let k = 0; k < this.solverIterations; k++) {
            for (const arb of live) this._applyImpulses(arb);
        }

        // 5) ground flags
        for (const arb of live) {
            let pn = 0;
            for (const c of arb.contacts) pn = Math.max(pn, c.Pn);
            if (pn <= 0) continue;
            if (arb.a.dyn && arb.ny > this.groundNormalY) arb.a.rb.isGrounded = true;
            if (arb.b.dyn && arb.ny < -this.groundNormalY) arb.b.rb.isGrounded = true;
        }

        // 6) remove leftover overlap by moving positions (adds no velocity)
        for (const arb of live) this._correct(arb);

        // 7) integrate positions
        for (const it of items) {
            if (!it.dyn) continue;
            const di = dt * it.tsf;
            if (!Number.isFinite(it.vx + it.vy + it.w)) { it.vx = it.vy = it.w = 0; }
            it.px += it.vx * di;
            it.py += it.vy * di;
            it.ang += it.w * di;
        }
    }

    _correct(arb) {
        const A = arb.a, B = arb.b;
        const total = A.invM + B.invM;
        if (total === 0) return;

        let depth = 0;
        for (const c of arb.contacts) depth = Math.max(depth, -c.sep);
        const corr = Math.max(0, depth - this.slop) * this.positionCorrection / total;
        if (corr === 0) return;

        A.px -= arb.nx * corr * A.invM; A.py -= arb.ny * corr * A.invM;
        B.px += arb.nx * corr * B.invM; B.py += arb.ny * corr * B.invM;
    }

    _refresh(it) {
        const c = Math.cos(it.ang), s = Math.sin(it.ang);
        it.ax = c; it.ay = s;
        it.bx = -s; it.by = c;
        // centre of the box = centre of mass minus the rotated offset
        it.cx = it.px - (c * it.comx - s * it.comy);
        it.cy = it.py - (s * it.comx + c * it.comy);

        if (it.kind === "shapes") {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (let i = 0; i < it.ws.length; i++) {
                const w = it.ws[i];
                updateWorldShape(w, it.local[i], it.cx, it.cy, c, s);
                if (w.minX < minX) minX = w.minX;
                if (w.minY < minY) minY = w.minY;
                if (w.maxX > maxX) maxX = w.maxX;
                if (w.maxY > maxY) maxY = w.maxY;
            }
            if (minX === Infinity) { minX = maxX = it.cx; minY = maxY = it.cy; }
            it.minX = minX; it.minY = minY; it.maxX = maxX; it.maxY = maxY;
            return;
        }

        const ex = Math.abs(c) * it.hx + Math.abs(s) * it.hy;
        const ey = Math.abs(s) * it.hx + Math.abs(c) * it.hy;
        it.minX = it.cx - ex; it.maxX = it.cx + ex;
        it.minY = it.cy - ey; it.maxY = it.cy + ey;
    }

    _insert(index, it) {
        const size = this._gridCellSize;
        const x0 = Math.floor(it.minX / size), x1 = Math.floor(it.maxX / size);
        const y0 = Math.floor(it.minY / size), y1 = Math.floor(it.maxY / size);
        for (let x = x0; x <= x1; x++) {
            for (let y = y0; y <= y1; y++) {
                const key = ((x & 0xffff) << 16) | (y & 0xffff);
                let cell = this._grid.get(key);
                if (!cell) this._grid.set(key, (cell = []));
                cell.push(index);
            }
        }
    }

    // ───────────────────────── narrow phase ─────────────────────────

    _pair(A, B) {
        // quick AABB reject
        if (A.maxX <= B.minX || B.maxX <= A.minX || A.maxY <= B.minY || B.maxY <= A.minY) return;

        const general = A.kind !== "box" || B.kind !== "box";
        const trigger = A.trigger || B.trigger;
        const movable = A.dyn || B.dyn;

        if (!trigger && !movable) {
            // two things that can't move: events only
            if (general ? this._overlapShapes(A, B) : this._overlap(A, B)) this._record(A, B, false);
            return;
        }

        if (trigger) {
            if (general ? this._overlapShapes(A, B) : this._overlap(A, B)) this._record(A, B, true);
            return;
        }

        // keep a stable order so cached impulses match between frames
        let a = A, b = B;
        if (a.e.id > b.e.id) { a = B; b = A; }

        const m = this._m;

        if (!general) {
            if (!this._manifold(a, b, m) || m.pts.length === 0) return;
            this._record(a, b, false);
            this._feed(a, b, a.e.id + "|" + b.e.id, m);
            return;
        }

        // shapes: every piece of A against every piece of B (one arbiter per pair of pieces)
        const sa = this._shapesOf(a), sb = this._shapesOf(b);
        let touched = false;

        for (let i = 0; i < sa.length; i++) {
            const SA = sa[i];
            for (let j = 0; j < sb.length; j++) {
                const SB = sb[j];
                if (SA.maxX <= SB.minX || SB.maxX <= SA.minX || SA.maxY <= SB.minY || SB.maxY <= SA.minY) continue;
                if (!collide(SA, SB, m)) continue;
                touched = true;
                this._feed(a, b, a.e.id + "|" + b.e.id + "|" + i + "|" + j, m);
            }
        }
        if (touched) this._record(a, b, false);
    }

    /** Create / update the arbiter for one manifold (keeps impulses between frames = warm start). */
    _feed(a, b, key, m) {
        let arb = this._arbiters.get(key);
        if (!arb) {
            arb = { a, b, contacts: [], nx: 0, ny: 0, fric: 0, e: 0, stamp: 0 };
            this._arbiters.set(key, arb);
        } else {
            arb.a = a; arb.b = b; // fresh item objects every step
        }

        const old = arb.contacts;
        const next = [];
        const md2 = this.matchDistance * this.matchDistance;

        for (const p of m.pts) {
            const c = { x: p.x, y: p.y, sep: p.sep, Pn: 0, Pt: 0, mN: 0, mT: 0, bias: 0, rest: 0, r1x: 0, r1y: 0, r2x: 0, r2y: 0 };
            if (this.warmStarting) {
                for (const o of old) {
                    const dx = o.x - c.x, dy = o.y - c.y;
                    if (dx * dx + dy * dy <= md2) { c.Pn = o.Pn; c.Pt = o.Pt; break; }
                }
            }
            next.push(c);
        }

        arb.contacts = next;
        arb.nx = m.nx;
        arb.ny = m.ny;
        arb.fric = Math.sqrt(a.fric * b.fric);
        arb.e = Math.max(a.bounce, b.bounce);
        arb.stamp = this._stamp;
    }

    /** World-space pieces of an item. A plain box is turned into a 4-point polygon on demand. */
    _shapesOf(it) {
        if (it.kind === "shapes") return it.ws;

        if (it.boxStamp !== this._rs) {
            let w = it.boxWs;
            if (!w) w = it.boxWs = [makeWorldShape({ t: 1, n: 4, r: 0 })];
            const sh = w[0];
            const hx = it.hx, hy = it.hy;
            const lx = [-hx, hx, hx, -hx], ly = [-hy, -hy, hy, hy];
            const lnx = [0, 1, 0, -1], lny = [-1, 0, 1, 0];
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (let i = 0; i < 4; i++) {
                const x = it.cx + it.ax * lx[i] + it.bx * ly[i];
                const y = it.cy + it.ay * lx[i] + it.by * ly[i];
                sh.x[i] = x; sh.y[i] = y;
                sh.nx[i] = it.ax * lnx[i] + it.bx * lny[i];
                sh.ny[i] = it.ay * lnx[i] + it.by * lny[i];
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
            sh.minX = minX; sh.maxX = maxX; sh.minY = minY; sh.maxY = maxY;
            it.boxStamp = this._rs;
        }
        return it.boxWs;
    }

    /** Boolean overlap for triggers / static pairs when a shape is involved. */
    _overlapShapes(A, B) {
        const sa = this._shapesOf(A), sb = this._shapesOf(B);
        const m = this._m2;
        for (let i = 0; i < sa.length; i++) {
            for (let j = 0; j < sb.length; j++) {
                const SA = sa[i], SB = sb[j];
                if (SA.maxX <= SB.minX || SB.maxX <= SA.minX || SA.maxY <= SB.minY || SB.maxY <= SA.minY) continue;
                if (collide(SA, SB, m)) return true;
            }
        }
        return false;
    }

    _record(A, B, trigger) {
        const ia = A.e.id, ib = B.e.id;
        const key = ia < ib ? ia + "|" + ib : ib + "|" + ia;
        if (!this._touched.has(key)) this._touched.set(key, { a: A.e, b: B.e, trigger });
    }

    /** Boolean SAT test (used for triggers and static-static event pairs). */
    _overlap(A, B) {
        const dpx = B.cx - A.cx, dpy = B.cy - A.cy;
        const dAx = A.ax * dpx + A.ay * dpy, dAy = A.bx * dpx + A.by * dpy;
        const dBx = B.ax * dpx + B.ay * dpy, dBy = B.bx * dpx + B.by * dpy;

        const c11 = Math.abs(A.ax * B.ax + A.ay * B.ay), c12 = Math.abs(A.ax * B.bx + A.ay * B.by);
        const c21 = Math.abs(A.bx * B.ax + A.by * B.ay), c22 = Math.abs(A.bx * B.bx + A.by * B.by);

        if (Math.abs(dAx) - A.hx - (c11 * B.hx + c12 * B.hy) > 0) return false;
        if (Math.abs(dAy) - A.hy - (c21 * B.hx + c22 * B.hy) > 0) return false;
        if (Math.abs(dBx) - (c11 * A.hx + c21 * A.hy) - B.hx > 0) return false;
        if (Math.abs(dBy) - (c12 * A.hx + c22 * A.hy) - B.hy > 0) return false;
        return true;
    }

    /**
     * Box vs box manifold (SAT + clipping, in the style of Box2D-Lite).
     * Fills out.nx/ny (A → B) and out.pts [{x, y, sep}].
     */
    _manifold(A, B, out) {
        out.pts.length = 0;

        const dpx = B.cx - A.cx, dpy = B.cy - A.cy;
        const dAx = A.ax * dpx + A.ay * dpy, dAy = A.bx * dpx + A.by * dpy;
        const dBx = B.ax * dpx + B.ay * dpy, dBy = B.bx * dpx + B.by * dpy;

        const c11 = Math.abs(A.ax * B.ax + A.ay * B.ay), c12 = Math.abs(A.ax * B.bx + A.ay * B.by);
        const c21 = Math.abs(A.bx * B.ax + A.by * B.ay), c22 = Math.abs(A.bx * B.bx + A.by * B.by);

        const faceAx = Math.abs(dAx) - A.hx - (c11 * B.hx + c12 * B.hy);
        if (faceAx > 0) return false;
        const faceAy = Math.abs(dAy) - A.hy - (c21 * B.hx + c22 * B.hy);
        if (faceAy > 0) return false;
        const faceBx = Math.abs(dBx) - (c11 * A.hx + c21 * A.hy) - B.hx;
        if (faceBx > 0) return false;
        const faceBy = Math.abs(dBy) - (c12 * A.hx + c22 * A.hy) - B.hy;
        if (faceBy > 0) return false;

        // best separating axis (the one with the SMALLEST overlap)
        let axis = 0; // 0 A.x, 1 A.y, 2 B.x, 3 B.y
        let sep = faceAx;
        let nx = dAx > 0 ? A.ax : -A.ax;
        let ny = dAx > 0 ? A.ay : -A.ay;

        if (faceAy > REL_TOL * sep + ABS_TOL * A.hy) {
            axis = 1; sep = faceAy;
            nx = dAy > 0 ? A.bx : -A.bx;
            ny = dAy > 0 ? A.by : -A.by;
        }
        if (faceBx > REL_TOL * sep + ABS_TOL * B.hx) {
            axis = 2; sep = faceBx;
            nx = dBx > 0 ? B.ax : -B.ax;
            ny = dBx > 0 ? B.ay : -B.ay;
        }
        if (faceBy > REL_TOL * sep + ABS_TOL * B.hy) {
            axis = 3; sep = faceBy;
            nx = dBy > 0 ? B.bx : -B.bx;
            ny = dBy > 0 ? B.by : -B.by;
        }

        // reference face data
        let fnx, fny, front, snx, sny, negSide, posSide;
        let inc; // incident box + which of its edges

        if (axis === 0) {
            fnx = nx; fny = ny;
            front = A.cx * fnx + A.cy * fny + A.hx;
            snx = A.bx; sny = A.by;
            const side = A.cx * snx + A.cy * sny;
            negSide = -side + A.hy; posSide = side + A.hy;
            inc = B;
        } else if (axis === 1) {
            fnx = nx; fny = ny;
            front = A.cx * fnx + A.cy * fny + A.hy;
            snx = A.ax; sny = A.ay;
            const side = A.cx * snx + A.cy * sny;
            negSide = -side + A.hx; posSide = side + A.hx;
            inc = B;
        } else if (axis === 2) {
            fnx = -nx; fny = -ny;
            front = B.cx * fnx + B.cy * fny + B.hx;
            snx = B.bx; sny = B.by;
            const side = B.cx * snx + B.cy * sny;
            negSide = -side + B.hy; posSide = side + B.hy;
            inc = A;
        } else {
            fnx = -nx; fny = -ny;
            front = B.cx * fnx + B.cy * fny + B.hy;
            snx = B.ax; sny = B.ay;
            const side = B.cx * snx + B.cy * sny;
            negSide = -side + B.hx; posSide = side + B.hx;
            inc = A;
        }

        // incident edge: the edge of the other box most facing the reference face
        const lx = inc.ax * fnx + inc.ay * fny; // normal in the incident box's local frame
        const ly = inc.bx * fnx + inc.by * fny;
        const nlx = -lx, nly = -ly;
        let v0x, v0y, v1x, v1y;
        if (Math.abs(nlx) > Math.abs(nly)) {
            if (nlx > 0) { v0x = inc.hx; v0y = -inc.hy; v1x = inc.hx; v1y = inc.hy; }
            else { v0x = -inc.hx; v0y = inc.hy; v1x = -inc.hx; v1y = -inc.hy; }
        } else {
            if (nly > 0) { v0x = inc.hx; v0y = inc.hy; v1x = -inc.hx; v1y = inc.hy; }
            else { v0x = -inc.hx; v0y = -inc.hy; v1x = inc.hx; v1y = -inc.hy; }
        }
        const p0x = inc.cx + inc.ax * v0x + inc.bx * v0y;
        const p0y = inc.cy + inc.ay * v0x + inc.by * v0y;
        const p1x = inc.cx + inc.ax * v1x + inc.bx * v1y;
        const p1y = inc.cy + inc.ay * v1x + inc.by * v1y;

        // clip the incident edge against the two side planes
        let q = this._clip(p0x, p0y, p1x, p1y, -snx, -sny, negSide);
        if (!q) return false;
        q = this._clip(q[0], q[1], q[2], q[3], snx, sny, posSide);
        if (!q) return false;

        for (let k = 0; k < 2; k++) {
            const vx = q[k * 2], vy = q[k * 2 + 1];
            const separation = fnx * vx + fny * vy - front;
            if (separation <= 0) {
                out.pts.push({
                    // slide the point onto the reference face
                    x: vx - separation * fnx,
                    y: vy - separation * fny,
                    sep: separation,
                });
            }
        }

        out.nx = nx;
        out.ny = ny;
        return true;
    }

    /** Clip segment (p0,p1) to the half-plane dot(n, p) <= offset. Returns [x0,y0,x1,y1] or null. */
    _clip(p0x, p0y, p1x, p1y, nx, ny, offset) {
        const d0 = nx * p0x + ny * p0y - offset;
        const d1 = nx * p1x + ny * p1y - offset;
        const out = [];
        if (d0 <= 0) out.push(p0x, p0y);
        if (d1 <= 0) out.push(p1x, p1y);
        if (d0 * d1 < 0) {
            const t = d0 / (d0 - d1);
            out.push(p0x + t * (p1x - p0x), p0y + t * (p1y - p0y));
        }
        return out.length >= 4 ? out : null;
    }

    // ───────────────────────── contact solver ─────────────────────────

    _preStep(arb, invDt) {
        const { a: A, b: B, nx, ny } = arb;
        const tx = ny, ty = -nx;

        for (const c of arb.contacts) {
            c.r1x = c.x - A.px; c.r1y = c.y - A.py;
            c.r2x = c.x - B.px; c.r2y = c.y - B.py;

            const rn1 = c.r1x * nx + c.r1y * ny;
            const rn2 = c.r2x * nx + c.r2y * ny;
            const kN = A.invM + B.invM
                + A.invI * (c.r1x * c.r1x + c.r1y * c.r1y - rn1 * rn1)
                + B.invI * (c.r2x * c.r2x + c.r2y * c.r2y - rn2 * rn2);
            c.mN = kN > 0 ? 1 / kN : 0;

            const rt1 = c.r1x * tx + c.r1y * ty;
            const rt2 = c.r2x * tx + c.r2y * ty;
            const kT = A.invM + B.invM
                + A.invI * (c.r1x * c.r1x + c.r1y * c.r1y - rt1 * rt1)
                + B.invI * (c.r2x * c.r2x + c.r2y * c.r2y - rt2 * rt2);
            c.mT = kT > 0 ? 1 / kT : 0;

            // overlap is fixed by moving positions (see _correct), NOT by adding speed,
            // so fast impacts don't gain energy
            c.bias = 0;

            // bounce: based on the approach speed BEFORE the solver touches it
            const dvx = (B.vx - B.w * c.r2y) - (A.vx - A.w * c.r1y);
            const dvy = (B.vy + B.w * c.r2x) - (A.vy + A.w * c.r1x);
            const vn = dvx * nx + dvy * ny;
            c.rest = vn < -this.restitutionThreshold ? -arb.e * vn : 0;

            // warm start
            const Px = c.Pn * nx + c.Pt * tx;
            const Py = c.Pn * ny + c.Pt * ty;
            A.vx -= A.invM * Px; A.vy -= A.invM * Py;
            A.w -= A.invI * (c.r1x * Py - c.r1y * Px);
            B.vx += B.invM * Px; B.vy += B.invM * Py;
            B.w += B.invI * (c.r2x * Py - c.r2y * Px);
        }
    }

    _applyImpulses(arb) {
        const { a: A, b: B, nx, ny } = arb;
        const tx = ny, ty = -nx;

        for (const c of arb.contacts) {
            // ── normal ──
            let dvx = (B.vx - B.w * c.r2y) - (A.vx - A.w * c.r1y);
            let dvy = (B.vy + B.w * c.r2x) - (A.vy + A.w * c.r1x);
            const vn = dvx * nx + dvy * ny;

            let dPn = c.mN * (-vn + Math.max(c.bias, c.rest));
            const Pn0 = c.Pn;
            c.Pn = Math.max(Pn0 + dPn, 0);
            dPn = c.Pn - Pn0;

            let Px = dPn * nx, Py = dPn * ny;
            A.vx -= A.invM * Px; A.vy -= A.invM * Py;
            A.w -= A.invI * (c.r1x * Py - c.r1y * Px);
            B.vx += B.invM * Px; B.vy += B.invM * Py;
            B.w += B.invI * (c.r2x * Py - c.r2y * Px);

            // ── friction ──
            dvx = (B.vx - B.w * c.r2y) - (A.vx - A.w * c.r1y);
            dvy = (B.vy + B.w * c.r2x) - (A.vy + A.w * c.r1x);
            const vt = dvx * tx + dvy * ty;

            let dPt = c.mT * -vt;
            const maxPt = arb.fric * c.Pn;
            const Pt0 = c.Pt;
            c.Pt = Math.max(-maxPt, Math.min(maxPt, Pt0 + dPt));
            dPt = c.Pt - Pt0;

            Px = dPt * tx; Py = dPt * ty;
            A.vx -= A.invM * Px; A.vy -= A.invM * Py;
            A.w -= A.invI * (c.r1x * Py - c.r1y * Px);
            B.vx += B.invM * Px; B.vy += B.invM * Py;
            B.w += B.invI * (c.r2x * Py - c.r2y * Px);
        }
    }

    // ───────────────────────── write results back ─────────────────────────

    _writeBack(items) {
        for (const it of items) {
            if (!it.dyn) continue;
            const rb = it.rb;
            const t = it.t;

            rb.velocity.x = it.vx;
            rb.velocity.y = it.vy;
            rb.angularVelocity = it.w;
            rb.force.x = 0; rb.force.y = 0;
            rb.torque = 0;

            const c = Math.cos(it.ang), s = Math.sin(it.ang);
            const cx = it.px - (c * it.comx - s * it.comy);
            const cy = it.py - (s * it.comx + c * it.comy);

            if (cx !== it.startX || cy !== it.startY) {
                if (typeof t.setWorldPosition === "function" && t.worldPosition) t.setWorldPosition(cx, cy);
                else { t.position.x = cx; t.position.y = cy; t.markDirty?.(); }
            }
            if (!rb.freezeRotation && it.ang !== it.startAng) {
                if (typeof t.setWorldRotation === "function" && t.worldRotation) {
                    const r = t.worldRotation;
                    t.setWorldRotation(r.x, r.y, it.ang);
                } else { t.rotation.z = it.ang; t.markDirty?.(); }
            }
        }
    }

    destroy() {
        this._grid.clear();
        this._arbiters.clear();
        this._touched.clear();
    }
}