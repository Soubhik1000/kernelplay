import { Renderer } from "./Renderer.js";
import { AABB } from "../core/physics/Collision.js";
import { BoxDrawer } from "./drawers/BoxDrawer.js";
import { ShapeDrawer2D } from "./drawers/ShapeDrawer2D.js";
import { SpriteDrawer2D } from "./drawers/SpriteDrawer2D.js";

export class CanvasRenderer extends Renderer {
    init(game) {
        super.init(game);

        this.ctx = game.canvas.canvas.getContext("2d");
        this.camera = game.camera;
        this.debugPhysics = game.config.debugPhysics;  // rigidbodies
        this.debugBounds = game.config.debugBounds;   // renderer bounds + colliders
        this.debugCameras = game.config.debugCameras;  // cameras
        // console.log(game.config);


        // Fill background on init
        this.ctx.fillStyle = game.config.backgroundColor;
        this.ctx.fillRect(0, 0, game.config.width, game.config.height);
    }

    render(scene) {
        const { width, height } = scene.game.config;
        const ctx = this.ctx;

        ctx.clearRect(0, 0, width, height);

        // const camera = this.camera;
        // 🔥 GET CAMERA
        const camera = scene.getPrimaryCamera();
        if (!camera) {
            // console.warn("No camera found in scene");
            return;
        }

        const cameraBounds = camera.viewBounds;

        ctx.save();
        // ctx.translate(-camera.x, -camera.y);

        // 🔥 APPLY CAMERA TRANSFORM
        ctx.translate(-cameraBounds.x, -cameraBounds.y);
        ctx.scale(camera.zoom, camera.zoom);

        // 🔥 CHANGED: Use spatial grid query instead of looping all renderers
        const visibleRenderers = scene._getVisibleRenderers(cameraBounds);

        // 🔥 SORT BY Z-INDEX
        // visibleRenderers.sort((a, b) => a.zIndex - b.zIndex);

        // 🔥 Check entity.zIndex first, fallback to component.zIndex
        if (visibleRenderers.length > 1) {
            visibleRenderers.sort((a, b) => {
                const aZ = a.entity.zIndex ?? a.zIndex ?? 0;
                const bZ = b.entity.zIndex ?? b.zIndex ?? 0;
                return aZ - bZ;
            });
        }

        // const groups = new Map();
        // const nonBatch = [];

        let currentColor = null;

        for (const r of visibleRenderers) {
            if (typeof r.getRenderData === "function") {
                const rd = r.getRenderData();
                if (!rd) {
                    // getRenderData exists but returned null — fall through
                    currentColor = null;
                    r.render(ctx);
                    continue;
                }

                if (r.batchable !== false) {
                    // Switch fillStyle only when color changes
                    if (rd.color !== currentColor) {
                        ctx.fillStyle = rd.color;
                        currentColor = rd.color;
                    }
                } else {
                    currentColor = null;
                }

                // Dispatch by type
                switch (rd.type) {
                    case "box": BoxDrawer.draw(ctx, rd); break;
                    case "sprite": SpriteDrawer2D.draw(ctx, rd); break;
                    default: ShapeDrawer2D.draw(ctx, rd); break; // rect, circle, polygon etc
                }

            } else {
                // Legacy — no getRenderData at all
                currentColor = null;
                r.render(ctx);
            }
        }

        if (this.debugPhysics) this.drawRigidbodies(ctx, scene);
        if (this.debugBounds) this.drawRendererBounds(ctx, scene);
        if (this.debugBounds) this.drawColliders(ctx, scene);
        if (this.debugCameras) this.drawCameras(ctx, scene);

        ctx.restore();
    }

    // drawColliders(ctx, scene) {
    //     for (const collider of scene._colliders) {
    //         const bounds = collider.bounds;
    //         const cx = bounds.x + bounds.width / 2;
    //         const cy = bounds.y + bounds.height / 2;
    //         const angle = collider.transform?.rotation.z ?? 0;
    //         const isTrigger = collider.isTrigger;

    //         ctx.save();

    //         // ── Collider rectangle ────────────────────────────────────────
    //         ctx.strokeStyle = isTrigger ? "#FFD600" : "#00E676";
    //         ctx.lineWidth = isTrigger ? 1.5 : 2;
    //         if (isTrigger) ctx.setLineDash([5, 4]);
    //         else ctx.setLineDash([]);
    //         ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
    //         ctx.setLineDash([]);

    //         // ── Center dot — cyan ─────────────────────────────────────────
    //         ctx.fillStyle = "#00E5FF";
    //         ctx.beginPath();
    //         ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    //         ctx.fill();

    //         // ── Anchor point — red crosshair ──────────────────────────────
    //         const anchor = collider.anchor ?? { x: 0.5, y: 0.5 };
    //         const ax = bounds.x + bounds.width * anchor.x;
    //         const ay = bounds.y + bounds.height * anchor.y;
    //         const cross = 6;

    //         ctx.strokeStyle = "#FF1744";
    //         ctx.lineWidth = 1.5;
    //         ctx.beginPath();
    //         ctx.moveTo(ax - cross, ay); ctx.lineTo(ax + cross, ay);
    //         ctx.moveTo(ax, ay - cross); ctx.lineTo(ax, ay + cross);
    //         ctx.stroke();

    //         ctx.strokeStyle = "#FF1744";
    //         ctx.lineWidth = 1;
    //         ctx.beginPath();
    //         ctx.arc(ax, ay, 4, 0, Math.PI * 2);
    //         ctx.stroke();

    //         // ── Direction arrow — orange, longer ─────────────────────────
    //         const shorter = Math.min(bounds.width, bounds.height);
    //         const arrowLen = shorter * 0.55 + 18; // longer than before
    //         const headSize = 8;

    //         const tipX = cx + Math.sin(angle) * arrowLen;
    //         const tipY = cy - Math.cos(angle) * arrowLen;

    //         // Arrowhead points
    //         const lx = tipX - Math.cos(angle) * headSize - Math.sin(angle) * headSize;
    //         const ly = tipY - Math.sin(angle) * headSize + Math.cos(angle) * headSize;
    //         const rx = tipX + Math.cos(angle) * headSize - Math.sin(angle) * headSize;
    //         const ry = tipY + Math.sin(angle) * headSize + Math.cos(angle) * headSize;

    //         // Shaft — dashed orange
    //         ctx.strokeStyle = "#FF6D00";
    //         ctx.lineWidth = 2;
    //         ctx.setLineDash([6, 3]);
    //         ctx.beginPath();
    //         ctx.moveTo(cx, cy);
    //         ctx.lineTo(tipX, tipY);
    //         ctx.stroke();
    //         ctx.setLineDash([]);

    //         // Solid arrowhead — brighter orange
    //         ctx.strokeStyle = "#FFAB40";
    //         ctx.lineWidth = 2;
    //         ctx.beginPath();
    //         ctx.moveTo(tipX, tipY); ctx.lineTo(lx, ly);
    //         ctx.moveTo(tipX, tipY); ctx.lineTo(rx, ry);
    //         ctx.stroke();

    //         // Tip dot
    //         ctx.fillStyle = "#FFAB40";
    //         ctx.beginPath();
    //         ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
    //         ctx.fill();

    //         ctx.restore();
    //     }
    // }

    // drawColliders(ctx, scene) {
    //     // Rotated boxes only when the active engine really collides with rotated boxes
    //     // (Physics2DOBB sets usesOBB = true). Old engines / old colliders stay axis-aligned.
    //     const engineOBB = scene.game?.physics?.usesOBB;

    //     for (const collider of scene._colliders) {
    //         const t = collider.transform;
    //         const angle = t?.worldRotation?.z ?? t?.rotation?.z ?? 0;
    //         const isTrigger = collider.isTrigger;

    //         // ── geometry: centre + size + box rotation ───────────────────────
    //         const useOBB = engineOBB === true && typeof collider.getOBB === "function";
    //         let cx, cy, w, h, boxAngle;
    //         if (useOBB) {
    //             const o = collider.getOBB();
    //             cx = o.cx; cy = o.cy; w = o.hw * 2; h = o.hh * 2; boxAngle = o.angle;
    //         } else {
    //             const b = collider.bounds;
    //             cx = b.x + b.width / 2; cy = b.y + b.height / 2;
    //             w = b.width; h = b.height; boxAngle = 0;
    //         }

    //         ctx.save();

    //         // ── Collider rectangle (rotated about its centre) ────────────────
    //         ctx.translate(cx, cy);
    //         ctx.rotate(boxAngle);

    //         ctx.strokeStyle = isTrigger ? "#FFD600" : "#00E676";
    //         ctx.lineWidth = isTrigger ? 1.5 : 2;
    //         ctx.setLineDash(isTrigger ? [5, 4] : []);
    //         ctx.strokeRect(-w / 2, -h / 2, w, h);
    //         ctx.setLineDash([]);

    //         // ── Anchor point — red crosshair (rotates with the box) ──────────
    //         const anchor = collider.anchor ?? { x: 0.5, y: 0.5 };
    //         const ax = (anchor.x - 0.5) * w;
    //         const ay = (anchor.y - 0.5) * h;
    //         const cross = 6;

    //         ctx.strokeStyle = "#FF1744";
    //         ctx.lineWidth = 1.5;
    //         ctx.beginPath();
    //         ctx.moveTo(ax - cross, ay); ctx.lineTo(ax + cross, ay);
    //         ctx.moveTo(ax, ay - cross); ctx.lineTo(ax, ay + cross);
    //         ctx.stroke();

    //         ctx.lineWidth = 1;
    //         ctx.beginPath();
    //         ctx.arc(ax, ay, 4, 0, Math.PI * 2);
    //         ctx.stroke();

    //         // ── Center dot — cyan ────────────────────────────────────────────
    //         ctx.fillStyle = "#00E5FF";
    //         ctx.beginPath();
    //         ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    //         ctx.fill();

    //         // ── Center of mass — magenta (only when it is moved off-centre) ──
    //         const rb = collider.entity?.getComponent("rigidbody") || collider.entity?.getComponent("rigidbody2d");
    //         const com = rb?.centerOfMass;
    //         if (useOBB && com && (com.x !== 0 || com.y !== 0)) {
    //             ctx.strokeStyle = "#E040FB";
    //             ctx.fillStyle = "#E040FB";
    //             ctx.lineWidth = 1.5;
    //             ctx.beginPath();
    //             ctx.arc(com.x, com.y, 5, 0, Math.PI * 2);
    //             ctx.stroke();
    //             ctx.beginPath();
    //             ctx.arc(com.x, com.y, 1.8, 0, Math.PI * 2);
    //             ctx.fill();
    //         }

    //         ctx.restore();

    //         // ── Direction arrow — orange (drawn in world space, from the centre) ─
    //         ctx.save();
    //         const shorter = Math.min(w, h);
    //         const arrowLen = shorter * 0.55 + 18;
    //         const headSize = 8;

    //         const tipX = cx + Math.sin(angle) * arrowLen;
    //         const tipY = cy - Math.cos(angle) * arrowLen;

    //         const lx = tipX - Math.cos(angle) * headSize - Math.sin(angle) * headSize;
    //         const ly = tipY - Math.sin(angle) * headSize + Math.cos(angle) * headSize;
    //         const rx = tipX + Math.cos(angle) * headSize - Math.sin(angle) * headSize;
    //         const ry = tipY + Math.sin(angle) * headSize + Math.cos(angle) * headSize;

    //         ctx.strokeStyle = "#FF6D00";
    //         ctx.lineWidth = 2;
    //         ctx.setLineDash([6, 3]);
    //         ctx.beginPath();
    //         ctx.moveTo(cx, cy);
    //         ctx.lineTo(tipX, tipY);
    //         ctx.stroke();
    //         ctx.setLineDash([]);

    //         ctx.strokeStyle = "#FFAB40";
    //         ctx.lineWidth = 2;
    //         ctx.beginPath();
    //         ctx.moveTo(tipX, tipY); ctx.lineTo(lx, ly);
    //         ctx.moveTo(tipX, tipY); ctx.lineTo(rx, ry);
    //         ctx.stroke();

    //         ctx.fillStyle = "#FFAB40";
    //         ctx.beginPath();
    //         ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
    //         ctx.fill();

    //         ctx.restore();
    //     }
    // }

    // drawRigidbodies(ctx, scene) {
    //     // for (const rb of scene._rigidbody2D) {
    //     for (const rb of scene._rigidbodies) {
    //         const t = rb.entity?.getComponent("transform");
    //         if (!t) continue;

    //         const cx = t.position.x;
    //         const cy = t.position.y;
    //         const vx = rb.velocity?.x ?? 0;
    //         const vy = rb.velocity?.y ?? 0;
    //         const speed = Math.sqrt(vx * vx + vy * vy);

    //         ctx.save();

    //         // ── Velocity vector arrow ─────────────────────────────────
    //         if (speed > 0.5) {
    //             const scale = 0.1;
    //             const tipX = cx + vx * scale;
    //             const tipY = cy + vy * scale;
    //             const angle = Math.atan2(vy, vx);
    //             const headSz = 14;

    //             // Shaft
    //             ctx.strokeStyle = "#E040FB";
    //             ctx.lineWidth = 2.5;
    //             ctx.setLineDash([4, 3]);
    //             ctx.beginPath();
    //             ctx.moveTo(cx, cy);
    //             ctx.lineTo(tipX, tipY);
    //             ctx.stroke();
    //             ctx.setLineDash([]);

    //             // Arrowhead
    //             ctx.strokeStyle = "#EA80FC";
    //             ctx.lineWidth = 2.5;
    //             ctx.beginPath();
    //             ctx.moveTo(tipX, tipY);
    //             ctx.lineTo(tipX - Math.cos(angle - 0.4) * headSz, tipY - Math.sin(angle - 0.4) * headSz);
    //             ctx.moveTo(tipX, tipY);
    //             ctx.lineTo(tipX - Math.cos(angle + 0.4) * headSz, tipY - Math.sin(angle + 0.4) * headSz);
    //             ctx.stroke();

    //             // Tip dot
    //             ctx.fillStyle = "#EA80FC";
    //             ctx.beginPath();
    //             ctx.arc(tipX, tipY, 2.5, 0, Math.PI * 2);
    //             ctx.fill();
    //         }

    //         // ── Center dot — sleep aware ───────────────────────────────
    //         ctx.fillStyle = speed < 0.5 ? "#5a3f6b" : "#E040FB";
    //         ctx.beginPath();
    //         ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    //         ctx.fill();

    //         // ── isGrounded indicator — below entity ────────────────────
    //         ctx.fillStyle = rb.isGrounded ? "#00E676" : "#FF1744";
    //         ctx.beginPath();
    //         ctx.arc(cx, cy + 14, 3, 0, Math.PI * 2);
    //         ctx.fill();

    //         // Grounded label
    //         ctx.fillStyle = rb.isGrounded ? "#00E676" : "#FF1744";
    //         ctx.font = "15px JetBrains Mono, monospace";
    //         ctx.fillText(rb.isGrounded ? "G" : "A", cx + 30, cy + 18); // G = grounded, A = airborne

    //         // ── Speed label ────────────────────────────────────────────
    //         if (speed > 0.5) {
    //             ctx.fillStyle = "#CE93D8";
    //             ctx.font = "15px JetBrains Mono, monospace";
    //             ctx.fillText(`${speed.toFixed(0)}px/s`, cx - 25, cy - 30);
    //         }

    //         // ── Mass label ─────────────────────────────────────────────
    //         ctx.fillStyle = "#9C27B0";
    //         ctx.font = "15px JetBrains Mono, monospace";
    //         ctx.fillText(`m:${rb.mass ?? 1}`, cx - 55, cy + 20);

    //         ctx.restore();
    //     }
    // }

    drawColliders(ctx, scene) {
        // Rotated / real shapes only when the active engine really collides with them
        // (Physics2DOBB sets usesOBB = true). Old engines + old colliders stay axis-aligned.
        const engineOBB = scene.game?.physics?.usesOBB === true;

        for (const collider of scene._colliders) {
            const t = collider.transform;
            const angle = t?.worldRotation?.z ?? t?.rotation?.z ?? 0;
            const isTrigger = collider.isTrigger;
            const color = isTrigger ? "#FFD600" : "#00E676";

            // ── geometry ─────────────────────────────────────────────────────
            // shape collider (circle / capsule / polygon / edge / box)
            const sd = engineOBB && typeof collider.getShapeData === "function"
                ? collider.getShapeData(Math.abs(t.worldScale?.x ?? 1), Math.abs(t.worldScale?.y ?? 1))
                : null;

            let cx, cy, w, h, boxAngle;
            if (sd) {
                const o = collider.getOBB();
                cx = o.cx; cy = o.cy; w = o.hw * 2; h = o.hh * 2; boxAngle = o.angle;
            } else if (engineOBB && typeof collider.getOBB === "function") {
                const o = collider.getOBB();
                cx = o.cx; cy = o.cy; w = o.hw * 2; h = o.hh * 2; boxAngle = o.angle;
            } else {
                const b = collider.bounds;
                cx = b.x + b.width / 2; cy = b.y + b.height / 2;
                w = b.width; h = b.height; boxAngle = 0;
            }

            ctx.save();

            ctx.strokeStyle = color;
            ctx.lineWidth = isTrigger ? 1.5 : 2;
            ctx.setLineDash(isTrigger ? [5, 4] : []);

            if (sd) {
                // ── real shape, drawn in the entity's own (rotated) frame ────
                const wp = t.worldPosition ?? t.position;
                ctx.translate(wp.x, wp.y);
                ctx.rotate(angle);

                const pieces = sd.shapes;

                if (sd.fast) {
                    ctx.strokeRect(-sd.hx, -sd.hy, sd.hx * 2, sd.hy * 2);
                } else if (sd.type === "circle" || (pieces[0] && pieces[0].t === 0)) {
                    const c0 = pieces[0];
                    if (c0) {
                        ctx.beginPath();
                        ctx.arc(c0.x[0], c0.y[0], c0.r, 0, Math.PI * 2);
                        ctx.stroke();
                        // radius line → shows the rotation of the circle
                        ctx.beginPath();
                        ctx.moveTo(c0.x[0], c0.y[0]);
                        ctx.lineTo(c0.x[0] + c0.r, c0.y[0]);
                        ctx.stroke();
                    }
                } else if (sd.type === "capsule" && pieces[0]) {
                    const s0 = pieces[0];
                    const a = Math.atan2(s0.y[1] - s0.y[0], s0.x[1] - s0.x[0]);
                    ctx.beginPath();
                    ctx.arc(s0.x[0], s0.y[0], s0.r, a + Math.PI / 2, a + Math.PI * 1.5);
                    ctx.arc(s0.x[1], s0.y[1], s0.r, a - Math.PI / 2, a + Math.PI / 2);
                    ctx.closePath();
                    ctx.stroke();
                    // the core segment
                    ctx.globalAlpha = 0.45;
                    ctx.beginPath();
                    ctx.moveTo(s0.x[0], s0.y[0]);
                    ctx.lineTo(s0.x[1], s0.y[1]);
                    ctx.stroke();
                    ctx.globalAlpha = 1;
                } else if (sd.type === "edge") {
                    const o = sd.outline;
                    ctx.beginPath();
                    ctx.moveTo(o[0].x, o[0].y);
                    for (let i = 1; i < o.length; i++) ctx.lineTo(o[i].x, o[i].y);
                    if (sd.closed) ctx.closePath();
                    ctx.stroke();
                    // vertices
                    ctx.fillStyle = color;
                    for (const p of o) {
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else {
                    // polygon (or a box with an offset)
                    const o = sd.outline;
                    if (o.length) {
                        ctx.beginPath();
                        ctx.moveTo(o[0].x, o[0].y);
                        for (let i = 1; i < o.length; i++) ctx.lineTo(o[i].x, o[i].y);
                        ctx.closePath();
                        ctx.stroke();
                    }
                    // concave polygons are split into convex pieces — show the seams faintly
                    if (pieces.length > 1) {
                        ctx.globalAlpha = 0.3;
                        ctx.lineWidth = 1;
                        ctx.setLineDash([3, 3]);
                        for (const p of pieces) {
                            ctx.beginPath();
                            ctx.moveTo(p.x[0], p.y[0]);
                            for (let i = 1; i < p.n; i++) ctx.lineTo(p.x[i], p.y[i]);
                            ctx.closePath();
                            ctx.stroke();
                        }
                        ctx.globalAlpha = 1;
                    }
                }
                ctx.setLineDash([]);

                // centre of mass (relative to the entity origin, rotates with it)
                const rb = collider.entity?.getComponent("rigidbody") || collider.entity?.getComponent("rigidbody2d");
                const com = rb?.centerOfMass;
                if (com && (com.x !== 0 || com.y !== 0)) {
                    ctx.strokeStyle = "#E040FB";
                    ctx.fillStyle = "#E040FB";
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.arc(com.x, com.y, 5, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(com.x, com.y, 1.8, 0, Math.PI * 2);
                    ctx.fill();
                }

                // entity origin — cyan
                ctx.fillStyle = "#00E5FF";
                ctx.beginPath();
                ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
                ctx.fill();

                // anchor — relative to the shape's own bounding box
                const anchor = collider.anchor ?? { x: 0.5, y: 0.5 };
                const ax = sd.minX + (sd.maxX - sd.minX) * anchor.x;
                const ay = sd.minY + (sd.maxY - sd.minY) * anchor.y;
                ctx.strokeStyle = "#FF1744";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(ax - 6, ay); ctx.lineTo(ax + 6, ay);
                ctx.moveTo(ax, ay - 6); ctx.lineTo(ax, ay + 6);
                ctx.stroke();
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.arc(ax, ay, 4, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                // ── plain box: rotated about its centre when the engine does OBB ──
                ctx.translate(cx, cy);
                ctx.rotate(boxAngle);
                ctx.strokeRect(-w / 2, -h / 2, w, h);
                ctx.setLineDash([]);

                const anchor = collider.anchor ?? { x: 0.5, y: 0.5 };
                const ax = (anchor.x - 0.5) * w;
                const ay = (anchor.y - 0.5) * h;
                ctx.strokeStyle = "#FF1744";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(ax - 6, ay); ctx.lineTo(ax + 6, ay);
                ctx.moveTo(ax, ay - 6); ctx.lineTo(ax, ay + 6);
                ctx.stroke();
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.arc(ax, ay, 4, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = "#00E5FF";
                ctx.beginPath();
                ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
                ctx.fill();

                const rb = collider.entity?.getComponent("rigidbody") || collider.entity?.getComponent("rigidbody2d");
                const com = rb?.centerOfMass;
                if (engineOBB && com && (com.x !== 0 || com.y !== 0)) {
                    ctx.strokeStyle = "#E040FB";
                    ctx.fillStyle = "#E040FB";
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.arc(com.x, com.y, 5, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.arc(com.x, com.y, 1.8, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            ctx.restore();

            // ── Direction arrow — orange (world space, from the collider centre) ──
            ctx.save();
            const shorter = Math.min(w, h);
            const arrowLen = shorter * 0.55 + 18;
            const headSize = 8;

            const tipX = cx + Math.sin(angle) * arrowLen;
            const tipY = cy - Math.cos(angle) * arrowLen;

            const lx = tipX - Math.cos(angle) * headSize - Math.sin(angle) * headSize;
            const ly = tipY - Math.sin(angle) * headSize + Math.cos(angle) * headSize;
            const rx = tipX + Math.cos(angle) * headSize - Math.sin(angle) * headSize;
            const ry = tipY + Math.sin(angle) * headSize + Math.cos(angle) * headSize;

            ctx.strokeStyle = "#FF6D00";
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 3]);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = "#FFAB40";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY); ctx.lineTo(lx, ly);
            ctx.moveTo(tipX, tipY); ctx.lineTo(rx, ry);
            ctx.stroke();

            ctx.fillStyle = "#FFAB40";
            ctx.beginPath();
            ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        }
    }

    drawRigidbodies(ctx, scene) {
        const engineOBB = scene.game?.physics?.usesOBB === true;
        // remembers where each body's centre of mass has been (for the trail)
        this._comTrails ??= new WeakMap();

        for (const rb of scene._rigidbodies) {
            const t = rb.entity?.getComponent("transform");
            if (!t) continue;

            // ── body centre (world) + rotation ────────────────────────────
            const wp = t.worldPosition ?? t.position;
            const angle = t.worldRotation?.z ?? t.rotation?.z ?? 0;
            const bx = wp.x;
            const by = wp.y;

            // ── centre of mass (world): offset rotates with the body ──────
            const com = rb.centerOfMass ?? { x: 0, y: 0 };
            const hasCOM = com.x !== 0 || com.y !== 0;
            let cx = bx;
            let cy = by;
            if (engineOBB && hasCOM) {
                const c = Math.cos(angle), s = Math.sin(angle);
                cx = bx + c * com.x - s * com.y;
                cy = by + s * com.x + c * com.y;
            }

            const vx = rb.velocity?.x ?? 0;
            const vy = rb.velocity?.y ?? 0;
            const speed = Math.sqrt(vx * vx + vy * vy);
            const w = rb.angularVelocity ?? 0;

            ctx.save();

            // ── COM trail — how the balance point moves while it falls / spins ──
            // if (engineOBB && (speed > 0.5 || Math.abs(w) > 0.05)) {
            //     let trail = this._comTrails.get(rb);
            //     if (!trail) this._comTrails.set(rb, (trail = []));
            //     const last = trail[trail.length - 1];
            //     if (!last || Math.hypot(cx - last.x, cy - last.y) > 3) {
            //         trail.push({ x: cx, y: cy });
            //         if (trail.length > 45) trail.shift();
            //     }
            //     for (let i = 1; i < trail.length; i++) {
            //         ctx.strokeStyle = `rgba(224, 64, 251, ${(i / trail.length) * 0.7})`;
            //         ctx.lineWidth = 1 + (i / trail.length) * 2;
            //         ctx.beginPath();
            //         ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
            //         ctx.lineTo(trail[i].x, trail[i].y);
            //         ctx.stroke();
            //     }
            // } else if (this._comTrails.has(rb)) {
            //     this._comTrails.delete(rb); // at rest → clear the trail
            // }

            // ── Velocity vector arrow (starts at the centre of mass) ──────
            if (speed > 0.5) {
                const scale = 0.1;
                const tipX = cx + vx * scale;
                const tipY = cy + vy * scale;
                const a = Math.atan2(vy, vx);
                const headSz = 14;

                ctx.strokeStyle = "#E040FB";
                ctx.lineWidth = 2.5;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(tipX, tipY);
                ctx.stroke();
                ctx.setLineDash([]);

                ctx.strokeStyle = "#EA80FC";
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.moveTo(tipX, tipY);
                ctx.lineTo(tipX - Math.cos(a - 0.4) * headSz, tipY - Math.sin(a - 0.4) * headSz);
                ctx.moveTo(tipX, tipY);
                ctx.lineTo(tipX - Math.cos(a + 0.4) * headSz, tipY - Math.sin(a + 0.4) * headSz);
                ctx.stroke();

                ctx.fillStyle = "#EA80FC";
                ctx.beginPath();
                ctx.arc(tipX, tipY, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }

            // ── Gravity plumb line from the COM — if it leaves the support, it topples ──
            if (engineOBB && rb.useGravity !== false && !rb.isKinematic) {
                ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
                ctx.lineWidth = 1;
                ctx.setLineDash([2, 4]);
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(cx, cy + 70);
                ctx.stroke();
                ctx.setLineDash([]);
                // little arrowhead
                ctx.beginPath();
                ctx.moveTo(cx - 4, cy + 63);
                ctx.lineTo(cx, cy + 70);
                ctx.lineTo(cx + 4, cy + 63);
                ctx.stroke();
            }

            // ── Body centre → COM link (shows how far the balance point is shifted) ──
            if (engineOBB && hasCOM) {
                ctx.strokeStyle = "#E040FB";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(bx, by);
                ctx.lineTo(cx, cy);
                ctx.stroke();

                // original centre — hollow cyan
                ctx.strokeStyle = "#00E5FF";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
                ctx.stroke();
            }

            // ── Centre of mass marker — sleep aware (ring + dot + cross) ──
            const still = speed < 0.5 && Math.abs(w) < 0.05;
            ctx.strokeStyle = still ? "#5a3f6b" : "#E040FB";
            ctx.fillStyle = still ? "#5a3f6b" : "#E040FB";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, 7, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy);
            ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, 3, 0, Math.PI * 2);
            ctx.fill();

            // ── isGrounded indicator — below the entity ──────────────────
            ctx.fillStyle = rb.isGrounded ? "#00E676" : "#FF1744";
            ctx.beginPath();
            ctx.arc(cx, cy + 14, 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.font = "15px JetBrains Mono, monospace";
            ctx.fillText(rb.isGrounded ? "G" : "A", cx + 30, cy + 18); // G = grounded, A = airborne

            // ── Speed label ───────────────────────────────────────────────
            if (speed > 0.5) {
                ctx.fillStyle = "#CE93D8";
                ctx.fillText(`${speed.toFixed(0)}px/s`, cx - 25, cy - 30);
            }

            // ── Spin label (rad/s, positive = clockwise) ──────────────────
            if (Math.abs(w) > 0.05) {
                ctx.fillStyle = "#FFAB40";
                ctx.fillText(`ω:${w.toFixed(1)}`, cx + 30, cy - 12);
            }

            // ── Mass label ────────────────────────────────────────────────
            ctx.fillStyle = "#9C27B0";
            ctx.fillText(`m:${rb.mass ?? 1}`, cx - 55, cy + 20);

            // ── COM label (only when moved) ───────────────────────────────
            if (hasCOM) {
                ctx.fillStyle = "#E040FB";
                ctx.fillText(`COM ${com.x},${com.y}`, cx - 40, cy + 38);
            }

            ctx.restore();
        }
    }

    drawRendererBounds(ctx, scene) {
        const hasCollider = new Set(scene._colliders.map(c => c.entity));

        for (const r of scene._renderers) {
            if (hasCollider.has(r.entity)) continue;
            if (!r._cachedBounds) continue;
            // console.log('hi');


            const b = r._cachedBounds;
            const t = r.entity?.getComponent("transform");
            const angle = t?.rotation?.z ?? 0;
            const cx = b.x + b.width / 2;
            const cy = b.y + b.height / 2;

            ctx.save();

            // Bounds rect — light blue dashed
            ctx.strokeStyle = "#29B6F6";
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 5]);
            ctx.strokeRect(b.x, b.y, b.width, b.height);
            ctx.setLineDash([]);

            // Center dot
            ctx.fillStyle = "#29B6F6";
            ctx.beginPath();
            ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
            ctx.fill();

            // Direction arrow — same style as collider arrow
            const arrowLen = Math.min(b.width, b.height) * 0.55 + 18;
            const headSize = 8;

            const tipX = cx + Math.sin(angle) * arrowLen;
            const tipY = cy - Math.cos(angle) * arrowLen;

            const lx = tipX - Math.cos(angle) * headSize - Math.sin(angle) * headSize;
            const ly = tipY - Math.sin(angle) * headSize + Math.cos(angle) * headSize;
            const rx = tipX + Math.cos(angle) * headSize - Math.sin(angle) * headSize;
            const ry = tipY + Math.sin(angle) * headSize + Math.cos(angle) * headSize;

            // Shaft — dashed blue
            ctx.strokeStyle = "#29B6F6";
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 3]);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();
            ctx.setLineDash([]);

            // Arrowhead — lighter blue
            ctx.strokeStyle = "#81D4FA";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY); ctx.lineTo(lx, ly);
            ctx.moveTo(tipX, tipY); ctx.lineTo(rx, ry);
            ctx.stroke();

            // Tip dot
            ctx.fillStyle = "#81D4FA";
            ctx.beginPath();
            ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        }
    }

    drawCameras(ctx, scene) {
        for (const cam of scene._cameras) {
            const vb = cam.viewBounds;
            if (!vb) continue;

            const isPrimary = cam === scene.getPrimaryCamera();

            ctx.save();

            // View frustum rect
            ctx.strokeStyle = isPrimary ? "#FF6E40" : "#FFAB91"; // orange / light orange
            ctx.lineWidth = isPrimary ? 2 : 1;
            ctx.setLineDash([8, 5]);
            ctx.strokeRect(vb.x, vb.y, vb.width, vb.height);
            ctx.setLineDash([]);

            // Center crosshair
            const cx = vb.x + vb.width / 2;
            const cy = vb.y + vb.height / 2;
            const sz = 10;

            ctx.strokeStyle = isPrimary ? "#FF6E40" : "#FFAB91";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - sz, cy); ctx.lineTo(cx + sz, cy);
            ctx.moveTo(cx, cy - sz); ctx.lineTo(cx, cy + sz);
            ctx.stroke();

            // Center dot
            ctx.fillStyle = isPrimary ? "#FF6E40" : "#FFAB91";
            ctx.beginPath();
            ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
            ctx.fill();

            // Label
            ctx.fillStyle = isPrimary ? "#FF6E40" : "#FFAB91";
            ctx.font = "9px JetBrains Mono, monospace";
            ctx.fillText(isPrimary ? "CAM [primary]" : "CAM", vb.x + 6, vb.y + 14);

            ctx.restore();
        }
    }
}
