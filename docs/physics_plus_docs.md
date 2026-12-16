# KernelPlayJS — Physics Plus Docs

Three swap-in 2D physics engines, three components, and the debug draws that go with them.

| File | What it is |
|---|---|
| `Physics2DSolver.js` | Fixed version of the original engine (AABB, mass-weighted push-out) |
| `Physics2DRigid.js` | AABB + rotation, friction, bounce, real momentum, swept CCD |
| `Physics2DOBB.js` | Rotated boxes + shapes, contact manifolds, toppling |
| `ShapeCollision2D.js` | Contact math used by `Physics2DOBB` (put it next to the engine) |
| `RigidbodyPlusComponent.js` | Rigidbody with rotation + collision mode |
| `ColliderPlusComponent.js` | Box collider with friction / bounciness |
| `ShapeColliderComponent.js` | One collider for box / circle / capsule / polygon / edge |
| `drawColliders.js`, `drawRigidbodies.js` | Debug draw methods |

## Table of Contents

- [Choosing an engine](#choosing-an-engine)
- [Quick start](#quick-start)
- [Units and conventions](#units-and-conventions)
- [RigidbodyPlusComponent](#rigidbodypluscomponent)
- [ColliderPlusComponent](#colliderpluscomponent)
- [ShapeColliderComponent](#shapecollidercomponent)
- [Materials: friction and bounciness](#materials-friction-and-bounciness)
- [Forces, torque and impulses](#forces-torque-and-impulses)
- [Continuous collision detection](#continuous-collision-detection)
- [Collisions, momentum and mass](#collisions-momentum-and-mass)
- [Toppling and center of mass](#toppling-and-center-of-mass)
- [Triggers and events](#triggers-and-events)
- [Engine reference](#engine-reference)
- [Component and engine compatibility](#component-and-engine-compatibility)
- [Debug drawing](#debug-drawing)
- [Recipes](#recipes)
- [Limits and known gaps](#limits-and-known-gaps)
- [Troubleshooting](#troubleshooting)
- [API reference](#api-reference)

---

## Choosing an engine

| | `Physics2DSolver` | `Physics2DRigid` | `Physics2DOBB` |
|---|---|---|---|
| Collider shapes | AABB box | AABB box | Box, circle, capsule, polygon, edge (oriented) |
| Rotation | no | visual only (collider stays AABB) | full: collider rotates, contacts create torque |
| `angularVelocity` / `torque` / `inertia` / `freezeRotation` | no | yes | yes |
| `friction` / `bounciness` | no | yes | yes |
| Momentum exchange | position push only | yes (impulses) | yes (impulses) |
| `collisionDetection: "continuous"` | sub-steps every fast body | swept time-of-impact | sub-stepping (up to 16 slices) |
| Toppling over edges | no | no | yes |
| Stacking stability | basic | basic | good (warm-started contact solver) |
| Cost | lowest | low | higher, but handled 10K entities in testing |

**Rule of thumb:** a simple platformer with boxes → `Physics2DRigid`. Rotating crates, balls, capsules, slopes, anything that should tip over → `Physics2DOBB`. `Physics2DSolver` is the fixed original if you only need bug fixes.

All three are independent files. Swapping engines needs no code changes in your game; components fall back gracefully (see [compatibility](#component-and-engine-compatibility)).

---

## Quick start

```js
import { RigidbodyPlusComponent } from "./physics/RigidbodyPlusComponent.js";
import { ColliderPlusComponent } from "./physics/ColliderPlusComponent.js";
import { ShapeColliderComponent } from "./physics/ShapeColliderComponent.js";

// a falling crate
const crate = new Entity("Crate");
crate.addComponent("transform", new TransformComponent({ position: { x: 400, y: 100 } }));
crate.addComponent("collider",  new ColliderPlusComponent({ width: 40, height: 40, friction: 0.5 }));
crate.addComponent("rigidbody", new RigidbodyPlusComponent({ mass: 2 }));

// a ball (Physics2DOBB for real circle collision)
const ball = new Entity("Ball");
ball.addComponent("transform", new TransformComponent({ position: { x: 300, y: 50 } }));
ball.addComponent("collider",  ShapeColliderComponent.circle(20, { bounciness: 0.7 }));
ball.addComponent("rigidbody", new RigidbodyPlusComponent({ mass: 1 }));

// static ground: a collider and NO rigidbody
const ground = new Entity("Ground");
ground.addComponent("transform", new TransformComponent({ position: { x: 400, y: 520 } }));
ground.addComponent("collider",  new ColliderPlusComponent({ width: 2000, height: 40 }));
```

- Register components under the keys you already use (`"collider"`, `"rigidbody"`). Component **add order does not matter**.
- A collider with no rigidbody is **static**. A collider with a rigidbody is **dynamic**.
- Add the **parent** entity to the scene; children come with it (see the hierarchy docs).

---

## Units and conventions

| Quantity | Unit |
|---|---|
| Position, size | pixels |
| Velocity | px/s |
| Gravity | `game.config.gravity2D` (default `980` px/s²), y points **down** |
| Rotation, angular velocity | radians, rad/s. Positive = clockwise on screen |
| Force | mass · px/s² |
| Impulse | mass · px/s (instant velocity change = impulse / mass) |
| Torque | mass · px²/s² |

Static things never move. Bodies with `mass <= 0` and `isKinematic` bodies are **immovable**: scripts move them (set `transform.position`), the engine does not integrate them and they do not carry things that stand on them.

---

## RigidbodyPlusComponent

```js
new RigidbodyPlusComponent({
  mass: 1,
  gravityScale: 1,
  isKinematic: false,
  drag: 0.05,
  useGravity: true,
  ignoreTimeScale: false,
  timeScale: null,

  angularDrag: 0.05,
  inertia: null,
  freezeRotation: false,
  centerOfMass: { x: 0, y: 0 },
  collisionDetection: "discrete",
});
```

| Option | Default | Description |
|---|---|---|
| `mass` | `1` | Heavier bodies move less when hit. `0` or less = immovable |
| `gravityScale` | `1` | Multiplier for gravity. `0` floats, negative rises |
| `isKinematic` | `false` | Not simulated; you move it from scripts |
| `drag` | `0.05` | Linear air drag (per second) |
| `useGravity` | `true` | Apply gravity |
| `ignoreTimeScale` | `false` | Keep moving at normal speed during slow motion |
| `timeScale` | `null` | Per-body time scale (`null` follows the game) |
| `angularDrag` | `0.05` | Rotation damping (per second) |
| `inertia` | `null` | `null` = automatic (from the collider and mass). A number = your own value |
| `freezeRotation` | `false` | Never rotates. **Use this on a platformer player** |
| `centerOfMass` | `{0,0}` | Balance point, offset from the entity origin in **world units**. Rotates with the body (`Physics2DOBB`) |
| `collisionDetection` | `"discrete"` | `"discrete"` or `"continuous"` |

**Data written by the engine** (read or set from scripts):

| Field | Description |
|---|---|
| `velocity {x,y,z}` | Current velocity (px/s). You can set it directly |
| `force {x,y,z}` | Pending force; cleared every step |
| `angularVelocity` | Spin (rad/s) |
| `torque` | Pending torque; cleared every step |
| `isGrounded` | `true` while standing on something (see below) |

**Methods:**

| Method | Description |
|---|---|
| `addForce(x, y)` | Force, applied over the step |
| `addForce(x, y, "impulse")` | Instant push |
| `addForce(x, y, 0, "impulse")` | Same (old signature still works) |
| `addImpulse(x, y)` | Shortcut for the impulse form |
| `addTorque(amount, mode = "force")` | Spin push, `"force"` or `"impulse"` |
| `addForceAtPosition(fx, fy, worldX, worldY, mode = "force")` | Push at a world point; off-center pushes spin the body |
| `setIgnoreTimeScale(bool)` | Toggle `ignoreTimeScale` |
| `setTimeScale(n \| null)` | Per-body time scale |

### isGrounded

| Engine | `isGrounded` is `true` when |
|---|---|
| `Physics2DSolver`, `Physics2DRigid` | the body is pushed up by something below it **and** is not moving upward. A wall or ceiling never sets it |
| `Physics2DOBB` | a contact pushes the body with a normal steeper than `groundNormalY` (default `0.7`, about 45°) and the contact carried weight |

It is reset every step, so read it in `update`. A steep slope (more than 45°) is not ground in `Physics2DOBB`.

---

## ColliderPlusComponent

A box collider with a physics material.

```js
new ColliderPlusComponent({
  width: 50,
  height: 50,
  isTrigger: false,
  friction: 0.4,
  bounciness: 0,
});
```

| Member | Description |
|---|---|
| `width`, `height` | Size in pixels (multiplied by the entity's world scale) |
| `isTrigger` | Overlap events only, no physical response |
| `friction`, `bounciness` | Material (see [Materials](#materials-friction-and-bounciness)) |
| `bounds` | Un-rotated world AABB (compatible with the old collider) |
| `getOBB(out?)` | `{ cx, cy, hw, hh, angle }` oriented box |
| `aabb` | World AABB that contains the rotated box |
| `containsPoint(x, y)` | Oriented point test |
| `rigidbody2d` | Looked up fresh each time (no stale cache) |

Under `Physics2DOBB` it rotates with the entity. Under the other engines the box stays axis-aligned.

---

## ShapeColliderComponent

**One component, five shapes.** Real shape collision exists only in `Physics2DOBB`. In any other engine the component quietly becomes its **axis-aligned bounding box** and logs one warning for non-box types.

```js
ShapeColliderComponent.box(40, 30)
ShapeColliderComponent.circle(20)
ShapeColliderComponent.capsule(30, 80)
ShapeColliderComponent.polygon([{ x: 0, y: -30 }, { x: 30, y: 30 }, { x: -30, y: 30 }])
ShapeColliderComponent.edge([{ x: -200, y: 0 }, { x: 0, y: -40 }, { x: 200, y: 0 }])

// or the options form
new ShapeColliderComponent({ type: "capsule", width: 30, height: 80, direction: "vertical" });
```

Every factory takes an options object as its last argument for `offset`, `isTrigger`, `friction`, `bounciness`.

### Options

| Option | Used by | Default | Description |
|---|---|---|---|
| `type` | all | `"box"` | `"box"`, `"circle"`, `"capsule"`, `"polygon"`, `"edge"` |
| `width`, `height` | box, capsule | `50`, `50` | Size |
| `radius` | circle | `25` | Radius |
| `direction` | capsule | `"vertical"` | `"vertical"` or `"horizontal"` |
| `points` | polygon, edge | `[]` | `[{x,y}]`, `[[x,y]]` or a flat `[x,y,x,y,...]` |
| `closed` | edge | `false` | Join the last point back to the first |
| `offset` | all | `{x:0,y:0}` | Shape position relative to the entity origin |
| `isTrigger` | all | `false` | Overlap events only |
| `friction`, `bounciness` | all | `0.4`, `0` | Material |
| `warnFallback` | all | `true` | Log the one-time "no shape collision here" warning |

### Shapes

| Shape | Notes |
|---|---|
| **Box** | A centered box takes the engine's fast box path. With an `offset` it becomes a polygon |
| **Circle** | `radius` is multiplied by the **larger** of the entity's x/y scale |
| **Capsule** | `width` × `height` is the capsule's bounding size. The round ends are `width/2` (vertical) or `height/2` (horizontal). If it is too short to have a straight part it becomes a circle |
| **Polygon** | At least 3 points. Winding does not matter. Convex polygons collide as one piece. **Concave polygons are split into triangles automatically** |
| **Edge** | A line or chain of lines, two-sided, no thickness. Meant for **static terrain** |

### Members

| Member | Description |
|---|---|
| `type`, `radius`, `direction`, `points`, `closed`, `offset`, `width`, `height` | Readable and settable. Changing any rebuilds the shape |
| `invalidate()` | Call after editing `points` **in place** (`points.push(...)`, `points[i].x = ...`) |
| `bounds` | Un-rotated world AABB. What non-OBB engines use |
| `getOBB()` | Oriented bounding box of the whole shape |
| `aabb` | World AABB that contains the rotated shape |
| `getShapeData(sx, sy)` | Scaled local shape data (used by the engine and by debug draw). Includes `centroid`, `size`, `outline`, `shapes` |
| `containsPoint(x, y)` | True shape test (works for mouse picking) |
| `width` / `height` getters | For non-box shapes they return the bounding box size, so older code keeps working |

### Fallback in other engines

| Shape under `Physics2DSolver` / `Physics2DRigid` | Behaves as |
|---|---|
| box | the same box (unrotated) |
| circle | a `2r × 2r` box |
| capsule | its bounding box |
| polygon | its bounding box |
| edge | its bounding box (a thin box for a flat edge) |

Switching to `Physics2DOBB` later needs no changes. The same entities start using real shapes.

---

## Materials: friction and bounciness

Set on the collider.

| Property | Range | Meaning |
|---|---|---|
| `friction` | `0` = ice, `1` = rubber | How much surfaces grip while sliding |
| `bounciness` | `0` = no bounce, `1` = perfect bounce | How much speed is kept after an impact |

Two colliders combine as:

- **friction** = `sqrt(frictionA × frictionB)` (so a `0` anywhere means no friction)
- **bounciness** = `max(bouncinessA, bouncinessB)`

Impacts slower than `restitutionThreshold` (default `100` px/s) never bounce, which stops resting objects from jittering.

> **Platformer tip:** `friction: 0.4` on a player that sets `velocity.x` every frame will make it cling to walls while pressing into them. Give the **player collider** `friction: 0`. Friction on the ground collider still slows pushed crates.

---

## Forces, torque and impulses

```js
// movement force (continuous)
rb.addForce(600, 0);

// jump (instant)
rb.addForce(0, -600, "impulse");     // or rb.addImpulse(0, -600)

// spin
rb.addTorque(5000);                  // continuous torque
rb.addTorque(2000, "impulse");       // instant spin

// push a crate at its top-right corner → it tips
rb.addForceAtPosition(300, 0, topRightX, topRightY);

// set values directly
rb.velocity.x = 200;
rb.angularVelocity = 3;
```

Torque from `addForceAtPosition` is `(point − centerOfMass) × force`. Automatic inertia is `mass × (w² + h²) / 12` for boxes, `mass × r² / 2` for circles, and a bounding-box estimate for other shapes, plus a parallel-axis term when `centerOfMass` is moved off the shape's center.

---

## Continuous collision detection

Fast bodies can skip over thin colliders in one step. Set per body:

```js
new RigidbodyPlusComponent({ collisionDetection: "continuous" });
```

| Engine | How "continuous" works |
|---|---|
| `Physics2DRigid` | **Swept test.** The body's box is swept to the exact moment of impact, stops there, then slides along the surface. Hits against another movable body that is already touching it (within `contactGap`, 1 px) are skipped, so pushing a crate does not jitter |
| `Physics2DOBB` | **Sub-stepping.** The whole world is stepped in slices small enough that the body moves less than half its size per slice (max `maxSubSteps`, default 16) |
| `Physics2DSolver` | Sub-steps for every fast body automatically (`maxSubSteps`, default 8) |

`"discrete"` bodies use one straight move per step: cheapest, but they can tunnel through thin things at high speed.

Use `"continuous"` for bullets and other fast, small objects, not for everything.

---

## Collisions, momentum and mass

- **Both masses and both velocities matter.** A heavy fast body pushes a light one along instead of stopping dead. A 10 kg box at 300 px/s hitting a resting 1 kg box leaves both moving at about 272.7 px/s (inelastic). With `bounciness: 1` equal masses swap speeds.
- **Separation shares by mass.** When two dynamic bodies overlap, the heavier body moves less; static bodies never move.
- **Velocity is only cancelled when it points into the surface**, so jumping and sliding along walls feel right.
- **Collision events fire once per pair per step**.
- **Mass `0` is immovable.** Other bodies still fall and collide with it.

---

## Toppling and center of mass

`Physics2DOBB` pushes at the **contact point**, not the center. A box on a ledge stays put while its center of mass is over the support and tips off when it passes the edge.

```js
// default: balance point at the center of the box
new RigidbodyPlusComponent({ mass: 2 });

// weight shifted to one side: a box sitting on a ledge is far more stable
// (or far less) depending on which way the offset points
new RigidbodyPlusComponent({ mass: 2, centerOfMass: { x: -40, y: 0 } });
```

- `centerOfMass` is measured from the entity origin in world units and rotates with the body.
- For an off-center polygon, use its centroid: `collider.getShapeData(1, 1).centroid`.
- Use `freezeRotation: true` for anything that must not tip (a player).
- Tested: a 100 px box on a 200 px ledge edge stays with its center of mass at 190 and falls off at 215. Moving `centerOfMass` back 40 px keeps it on.

---

## Triggers and events

- A collider with `isTrigger: true` produces **overlap events only**: no push, no friction.
- Pairs that can't move (static vs static, trigger vs anything) still report overlaps.
- Events go through `scene._dispatchCollisionEvents(entityA, entityB, isTrigger)` exactly like before, **once per pair per step**.

---

## Engine reference

### `Physics2DSolver`

The original engine with the bugs fixed.

- Only dynamic bodies are pushed out (a platform added before the player no longer sinks).
- The rigidbody is looked up fresh every step (add order is irrelevant).
- Bounds are re-read after every push, and each pair is resolved once.
- Fast bodies are sub-stepped. Velocity is only cancelled into the surface.
- Push-out happens in world space, so child colliders work.
- `mass <= 0` is immovable.

| Property | Default | Description |
|---|---|---|
| `maxSubSteps` | `8` | Anti-tunnelling slices |
| `solverIterations` | `3` | Push-out passes |
| `skin` | `0.0001` | Tiny gap kept after resolving |

### `Physics2DRigid`

| Property | Default | Description |
|---|---|---|
| `solverIterations` | `3` | Overlap passes per step |
| `skin` | `0.0001` | Gap kept after resolving |
| `restitutionThreshold` | `100` | px/s below which nothing bounces |
| `maxSweepIterations` | `4` | Slide steps for a continuous body |
| `contactGap` | `1` | px: closer than this to a movable body counts as touching (not swept) |
| `defaultFriction` | `0.4` | Used when a collider has no `friction` |
| `usesOBB` | `false` | Flag read by the debug draws |

Rotation (`angularVelocity`, `torque`) is integrated and written to the transform, but colliders stay axis-aligned.

### `Physics2DOBB`

| Property | Default | Description |
|---|---|---|
| `solverIterations` | `10` | Contact solver passes per slice |
| `maxSubSteps` | `16` | Cap for continuous slicing |
| `positionCorrection` | `0.6` | Share of leftover overlap removed per slice |
| `slop` | `0.5` | px of overlap tolerated (stops jitter; boxes rest about 0.5 px into the floor) |
| `restitutionThreshold` | `100` | px/s below which nothing bounces |
| `warmStarting` | `true` | Reuse last frame's contact impulses (stable stacks) |
| `matchDistance` | `4` | px for matching contacts between frames |
| `groundNormalY` | `0.7` | Normal steepness that counts as ground |
| `defaultFriction` | `0.4` | Used when a collider has no `friction` |
| `usesOBB` | `true` | Flag read by the debug draws |

Overlap is removed by moving positions, not by adding velocity, so fast impacts gain no energy.

**Methods (all three engines):** `addForce(rb, x, y, mode)`, plus on `Physics2DRigid` and `Physics2DOBB`: `addTorque(rb, amount, mode)` and `addForceAtPosition(rb, fx, fy, px, py, mode)`. You normally call these through the rigidbody.

---

## Component and engine compatibility

| Component | `Physics2D` (old) | `Physics2DSolver` | `Physics2DRigid` | `Physics2DOBB` |
|---|---|---|---|---|
| `ColliderComponent` (old) | yes | yes | yes (default friction/bounce) | yes (box) |
| `ColliderPlusComponent` | yes (AABB) | yes (AABB) | yes | yes (rotated box) |
| `ShapeColliderComponent` | AABB fallback | AABB fallback | AABB fallback | **full shapes** |
| `RigidbodyComponent` (old) | yes | yes | yes (no rotation fields) | yes (no rotation fields) |
| `RigidbodyPlusComponent` | yes (extra fields ignored) | yes (extra fields ignored) | yes | yes |

Engines use defaults for any missing field, so you can migrate one component at a time.

---

## Debug drawing

Both methods read `scene.game.physics.usesOBB` so they draw what the active engine actually collides with.

### `drawColliders(ctx, scene)`

| Engine | Collider | Drawn |
|---|---|---|
| `Physics2DOBB` | `ShapeCollider` | the real shape, rotated: circle (with a radius line), capsule (with its core line), polygon (concave seams shown faintly), edge (with vertex dots) |
| `Physics2DOBB` | `ColliderPlus` | rotated box |
| any other engine | any | axis-aligned bounding box |

Also drawn: green outline (yellow dashed for triggers), cyan entity origin, red anchor crosshair, orange direction arrow, magenta `centerOfMass` marker when it is off-center.

### `drawRigidbodies(ctx, scene)`

- Velocity arrow, speed label, mass label, `G`/`A` grounded indicator.
- **Center of mass** ring at its real world position (rotates with the body), a link from the entity origin to the COM, and a hollow cyan ring at the origin.
- **COM trail** of recent positions while the body moves or spins, which shows how the balance point travels as it falls.
- Dotted **gravity plumb line** from the COM. When it leaves the supported area, the body tips.
- `ω` spin label (rad/s, positive = clockwise).

---

## Recipes

### Platformer player (capsule)

```js
player.addComponent("collider",  ShapeColliderComponent.capsule(28, 56, { friction: 0 }));
player.addComponent("rigidbody", new RigidbodyPlusComponent({
  mass: 1,
  freezeRotation: true,
  collisionDetection: "continuous",
}));

// in update()
this.rb.velocity.x = input.x * 220;
if (jump && this.rb.isGrounded) this.rb.addForce(0, -650, "impulse");
```

A capsule's rounded bottom slides over small steps and seams in the floor better than a box does.

### Bouncy ball

```js
ball.addComponent("collider",  ShapeColliderComponent.circle(16, { bounciness: 0.8, friction: 0.2 }));
ball.addComponent("rigidbody", new RigidbodyPlusComponent({ mass: 0.5 }));
```

### Ice patch and sticky floor

```js
ice.addComponent("collider",    new ColliderPlusComponent({ width: 300, height: 20, friction: 0 }));
mud.addComponent("collider",    new ColliderPlusComponent({ width: 300, height: 20, friction: 1 }));
```

### Ramp

```js
ramp.addComponent("transform", new TransformComponent({
  position: { x: 400, y: 500 }, rotation: { z: Math.PI / 10 },
}));
ramp.addComponent("collider", new ColliderPlusComponent({ width: 800, height: 20, friction: 0.6 }));
// a ball dropped on it rolls and spins (Physics2DOBB)
```

### Terrain with an edge collider

```js
ground.addComponent("collider", ShapeColliderComponent.edge([
  { x: -600, y: 0 }, { x: -200, y: 0 }, { x: 0, y: -60 }, { x: 200, y: 0 }, { x: 600, y: 0 },
]));
```

Static, no rigidbody. Fast bodies that touch it should be `"continuous"`.

### Funnel / bowl (concave polygon)

```js
bowl.addComponent("collider", ShapeColliderComponent.polygon([
  { x: -100, y: -60 }, { x: -60, y: -60 }, { x: -60, y: 40 },
  { x:  60, y:  40 }, { x:  60, y: -60 }, { x: 100, y: -60 },
  { x: 100, y:  80 }, { x: -100, y: 80 },
]));
```

Concave shapes are split automatically; no manual work needed.

### Seesaw / tipping crate

```js
crate.addComponent("collider",  new ColliderPlusComponent({ width: 100, height: 60, friction: 0.6 }));
crate.addComponent("rigidbody", new RigidbodyPlusComponent({ mass: 2 }));
// place it so its center is past the platform edge and it tips off
```

### Spinning pickup / wheel

```js
const rb = new RigidbodyPlusComponent({ mass: 1, useGravity: false, angularDrag: 0 });
rb.angularVelocity = 2;   // constant spin
```

### Explosion

```js
for (const rb of nearbyBodies) {
  const dx = rb.entity.getComponent("transform").worldPosition.x - ex;
  const dy = rb.entity.getComponent("transform").worldPosition.y - ey;
  const d = Math.max(Math.hypot(dx, dy), 1);
  rb.addForceAtPosition((dx / d) * 800, (dy / d) * 800, ex, ey, "impulse");
}
```

### Trigger zone

```js
zone.addComponent("collider", ShapeColliderComponent.circle(80, { isTrigger: true }));
```

### Bullet

```js
bullet.addComponent("collider",  ShapeColliderComponent.circle(4));
bullet.addComponent("rigidbody", new RigidbodyPlusComponent({
  mass: 0.1, useGravity: false, drag: 0, collisionDetection: "continuous",
}));
bullet.getComponent("rigidbody").velocity.x = 1500;
```

### Pushing crates with the player

Works in all engines. Make the crate heavier for resistance, and keep the player's `friction` at `0` so it does not stick to walls.

---

## Limits and known gaps

- **No sleeping.** Resting bodies are simulated every step.
- **Kinematic bodies** are immovable obstacles; they do not carry objects standing on them.
- **Concave polygons** are triangulated; a box sliding across a flat top made of several triangles can snag on a seam. Use a box or an edge for flat ground.
- **Edge colliders** have no thickness and are two-sided. Keep fast bodies `"continuous"` near them. They are intended to be static.
- **Scale:** a circle uses the larger scale axis (no ellipses), and negative (mirrored) scale is ignored.
- **Inertia** is exact for boxes and circles, and estimated from the bounding box for capsules and polygons. Override with `rigidbody.inertia` for precise values.
- **Continuous detection in `Physics2DOBB`** is capped at `maxSubSteps`. Extremely fast bodies (beyond about 16 slices' worth of movement) can still tunnel.
- **Continuous detection in `Physics2DRigid`** checks every collider, so use it only on the bodies that need it.
- **Rotation in `Physics2DRigid`** is visual only; the collider stays an AABB.
- **Rotated rigidbody children:** in `Physics2DOBB`, positions are written back in world space; a rigidbody child under a moving parent follows the existing hierarchy rule (a child rigidbody with a non-rigidbody parent is detached).
- Not verified in a browser; testing so far was in a Node harness with mock scenes.

---

## Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| Platform sinks under the player | Old engine moved collider A of each pair | Use any engine in this package |
| Everything stops falling after setting a mass to `0` | NaN from `force / 0` in the old engine | Fixed: `mass <= 0` is now immovable |
| Player sticks to walls | `friction` on the player collider | Set the player collider `friction: 0` |
| Player tips over | Rotation not frozen | `freezeRotation: true` |
| Ground detected at a wall or corner | Old engine chose the axis by smallest overlap | Fixed in all three engines |
| Fast object passes through a thin floor | `"discrete"` | `collisionDetection: "continuous"` |
| Shaking while pushing a crate (continuous) | Old sweep treated a touching crate as a wall | Fixed in `Physics2DRigid` (`contactGap`) |
| Circle/capsule collides like a box | Not on `Physics2DOBB` | Swap to `Physics2DOBB` (a one-time warning is logged) |
| Collider doesn't rotate | Engine is `Physics2DRigid` or older | Use `Physics2DOBB` |
| `ShapeCollision2D.js` import error | File not next to `Physics2DOBB.js` | Put them in the same folder |
| Box rests 0.5 px into the floor | `slop` | Lower `slop` (more jitter) or ignore |
| Resting stack slowly creeps | Too few solver passes | Raise `solverIterations` |
| Body "bounces" at tiny speeds | Threshold too low | Raise `restitutionThreshold` |
| `rb.addForce(x, y, "impulse")` does nothing | Old `RigidbodyComponent` signature | Use `RigidbodyPlusComponent` (accepts both forms) |
| Shape edit has no effect | Edited `points` in place | Call `collider.invalidate()` |
| Polygon collider does nothing | Fewer than 3 points | Add points (a warning is logged once) |
| Debug draw shows a box, not the shape | Engine is not `Physics2DOBB` | Expected: the draw shows what the engine uses |

---

## API reference

### RigidbodyPlusComponent

| Member | Type | Description |
|---|---|---|
| `mass` | number | Mass (`<= 0` = immovable) |
| `gravityScale` | number | Gravity multiplier |
| `isKinematic` | boolean | Not simulated |
| `drag`, `angularDrag` | number | Linear / angular damping |
| `useGravity` | boolean | Apply gravity |
| `ignoreTimeScale`, `timeScale` | boolean, number \| null | Time scaling |
| `inertia` | number \| null | Rotational inertia (`null` = automatic) |
| `freezeRotation` | boolean | Lock rotation |
| `centerOfMass` | `{x,y}` | Balance point (world units, from the origin) |
| `collisionDetection` | `"discrete" \| "continuous"` | Collision mode |
| `velocity`, `force` | `{x,y,z}` | Linear state |
| `angularVelocity`, `torque` | number | Rotational state |
| `isGrounded` | boolean | Standing on something |
| `addForce(x, y, [z], [mode])` | method | Force or impulse |
| `addImpulse(x, y)` | method | Instant push |
| `addTorque(amount, mode)` | method | Spin |
| `addForceAtPosition(fx, fy, wx, wy, mode)` | method | Push at a world point |
| `setIgnoreTimeScale(b)`, `setTimeScale(n)` | method | Time scale helpers |

### ColliderPlusComponent

| Member | Description |
|---|---|
| `width`, `height`, `isTrigger`, `friction`, `bounciness` | Options |
| `bounds`, `aabb` | Un-rotated / rotated-containing AABB |
| `getOBB(out?)` | Oriented box |
| `containsPoint(x, y)` | Oriented point test |
| `rigidbody2d` | Fresh rigidbody lookup |

### ShapeColliderComponent

| Member | Description |
|---|---|
| `static box / circle / capsule / polygon / edge(...)` | Factories |
| `type`, `width`, `height`, `radius`, `direction`, `points`, `closed`, `offset` | Shape parameters (settable) |
| `isTrigger`, `friction`, `bounciness`, `warnFallback` | Options |
| `invalidate()` | Rebuild after in-place edits |
| `bounds`, `aabb`, `getOBB(out?)` | Bounding data |
| `getShapeData(sx, sy)` | Scaled shape pieces, outline, centroid, size |
| `containsPoint(x, y)` | True shape point test |
| `rigidbody2d` | Fresh rigidbody lookup |

### Engines

| Member | `Solver` | `Rigid` | `OBB` |
|---|---|---|---|
| `addForce(rb, x, y, mode)` | yes | yes | yes |
| `addTorque(rb, amount, mode)` | no | yes | yes |
| `addForceAtPosition(rb, fx, fy, px, py, mode)` | no | yes | yes |
| `usesOBB` | undefined | `false` | `true` |
| `maxSubSteps` | 8 | n/a | 16 |
| `solverIterations` | 3 | 3 | 10 |
| `defaultFriction` | n/a | 0.4 | 0.4 |