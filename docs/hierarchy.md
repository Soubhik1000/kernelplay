# KernelPlayJS — Hierarchy (Parent / Child) Docs

Any entity can have one parent and any number of children. A child's position, rotation and scale are relative to its parent, so moving, rotating or scaling the parent carries the children with it — the same model as Unity's Transform hierarchy. Parenting, un-parenting and re-parenting all work at runtime.

## Table of Contents

- [Quick Start](#quick-start)
- [Core Concepts](#core-concepts)
- [Entity API](#entity-api)
  - [setParent](#setparent)
  - [detachFromParent](#detachfromparent)
  - [addChild / removeChild / detachChildren](#addchild--removechild--detachchildren)
  - [Reading the hierarchy](#reading-the-hierarchy)
  - [Searching the hierarchy](#searching-the-hierarchy)
  - [isDescendantOf](#isdescendantof)
  - [Active state](#active-state)
  - [Destroying](#destroying)
  - [onParentChanged hook](#onparentchanged-hook)
- [Transform API](#transform-api)
  - [Local values](#local-values)
  - [World values](#world-values)
  - [Setting world values](#setting-world-values)
- [Scene API](#scene-api)
- [Rigidbody Rule](#rigidbody-rule)
- [Recipes](#recipes)
- [Writing Renderers and Colliders](#writing-renderers-and-colliders)
- [Limits and Known Gaps](#limits-and-known-gaps)
- [Troubleshooting](#troubleshooting)
- [API Reference](#api-reference)

---

## Quick Start

```js
const player = TestPlayer(400, 300);
const gun    = Gun();

gun.setParent(player, false);                 // false = keep local values (offset from the player)
gun.getComponent("transform").setPosition(30, 0);

this.addEntity(player);                       // adding the parent also adds its children
```

Now the gun follows the player. Rotate the player and the gun swings around it.

```js
// inside the player's script
this.transform.rotation.z += dt;              // radians — the gun orbits the player
```

---

## Core Concepts

**Local vs world.** `transform.position`, `rotation` and `scale` are **local** — relative to the parent. `transform.worldPosition`, `worldRotation` and `worldScale` are the final values on screen. An entity with no parent has identical local and world values, so existing code keeps working.

**Rotation is in radians**, and positive rotation turns clockwise on screen (y points down), matching `ctx.rotate`.

**keepWorld.** When you parent or un-parent an entity you choose what stays put:

| `keepWorld` | What stays the same | What happens |
|---|---|---|
| `true` (default) | World position, rotation, scale | The entity does not move on screen. Its local values are recalculated. |
| `false` | Local position, rotation, scale | The entity jumps to wherever those local values land under the new parent. |

Use `false` when you build something and mean "offset from the parent". Use `true` when you attach something that is already in place, like picking up an item.

**Lazy and always current.** World values are cached and recalculated only when something above them changed. Reading `worldPosition` in `update` always returns the latest value, regardless of script update order.

**Ids.** Entities have numeric ids (`entity.id`). Anywhere an entity is accepted by the hierarchy API you can pass its id instead, as long as the entity calling it is already in a scene.

---

## Entity API

### setParent

```js
entity.setParent(parent, keepWorld = true)  // → boolean
```

One method does parenting, re-parenting and un-parenting.

| Call | Effect |
|---|---|
| `child.setParent(parentEntity)` | Parent it (world position kept) |
| `child.setParent(parentId)` | Parent it by numeric id |
| `child.setParent(otherParent)` | Re-parent from the current parent to another |
| `child.setParent(null)` | Un-parent — back to the scene root |
| `child.setParent(parent, false)` | Parent it and keep its **local** values |

Returns `true` on success, `false` if the request was refused (a warning is logged). It is refused when:

- the target is the entity itself
- the target is one of its own descendants (this would create a cycle)
- the target is in a different scene
- the target was destroyed
- the target id cannot be found, or you pass `undefined`

Passing `undefined` is treated as a bug, not as "no parent". This usually means a function returned nothing. Use `null` to un-parent.

Setting the same parent again is a harmless no-op that returns `true`.

```js
const ok = sword.setParent(player, false);
if (!ok) console.log("parenting was refused — see the warning above");
```

### detachFromParent

```js
entity.detachFromParent(keepWorld = true)   // same as setParent(null, keepWorld)
```

```js
item.detachFromParent();        // drop an item where it is
```

### addChild / removeChild / detachChildren

```js
parent.addChild(child, keepWorld = true)     // same as child.setParent(parent, keepWorld)
parent.removeChild(child, keepWorld = true)  // un-parent a child; false if it isn't one
parent.detachChildren(keepWorld = true)      // un-parent every child
```

`child` can be an entity or a numeric id.

### Reading the hierarchy

| Member | Type | Description |
|---|---|---|
| `entity.parent` | `Entity \| null` | The parent, or `null` at the root |
| `entity.parentId` | `number \| null` | The parent's id |
| `entity.children` | `Entity[]` | Direct children. **Read-only** — change it with `setParent`, never by editing the array |
| `entity.childIds` | `number[]` | Ids of the direct children |
| `entity.childCount` | `number` | Number of direct children |
| `entity.root` | `Entity` | The topmost ancestor (itself if it has no parent) |
| `entity.getChild(index)` | `Entity \| null` | Child by position, `null` if out of range |

```js
for (const child of this.entity.children) {
    child.getComponent("renderer").color = "#ff0000";
}

console.log(this.entity.root.name);
```

Children are kept in the order they were parented.

### Searching the hierarchy

```js
entity.findChild(name, recursive = true)  // → Entity | null
entity.getDescendants(out = [])           // → Entity[]  (children, grandchildren, ... depth first)
```

`findChild` looks at direct children first, then searches deeper unless `recursive` is `false`. `getDescendants` accepts an optional array to fill, so you can reuse one and avoid allocating every call.

```js
const muzzle = this.entity.findChild("Muzzle");
const everything = this.entity.getDescendants();
```

`scene.findByName` and `scene.findByTag` search the **whole scene**. Use `entity.findChild` to search only inside one hierarchy.

### isDescendantOf

```js
entity.isDescendantOf(other)   // → boolean — true if `other` is any ancestor
```

```js
if (enemy.isDescendantOf(boss)) { /* part of the boss */ }
```

### Active state

```js
entity.active               // this entity's own flag
entity.activeInHierarchy    // true only if this entity AND every ancestor is active
```

Disabling a parent disables its children without changing their own `active` flag, like Unity's `activeInHierarchy`. Updates, rendering and culling use `activeInHierarchy`.

```js
panel.active = false;               // all children of panel stop updating and drawing
panel.active = true;                // and come back
```

### Destroying

`entity.destroy()` destroys the entity **and all of its children** (deep). Each one's `onDestroy` runs, it is removed from its parent's child list, and the scene removes it at the end of the frame. Destroying a child does not affect its parent.

```js
bullet.destroy();               // just the bullet
enemy.destroy();                // the enemy and everything attached to it
```

### onParentChanged hook

Any component can react when its entity gets a new parent:

```js
class MyScript extends ScriptComponent {
    onParentChanged(oldParent, newParent) {
        // either can be null
        console.log("moved from", oldParent?.name, "to", newParent?.name);
    }
}
```

---

## Transform API

### Local values

Unchanged from before. These are relative to the parent.

```js
t.position.x += 10;              // local
t.rotation.z = Math.PI / 4;      // local, radians
t.scale.x = 2;                   // local

t.translate(dx, dy, dz);
t.setPosition(x, y, z);          // or setPosition({ x, y, z })
t.setRotation(x, y, z);
t.setScale(x, y, z);
t.getPosition();                 // copy of the local position
```

### World values

Read-only and cached. Do not modify or store these objects — read the numbers you need, or use `getWorldPosition()` for a copy.

```js
t.worldPosition   // { x, y, z }
t.worldRotation   // { x, y, z }  radians
t.worldScale      // { x, y, z }
t.getWorldPosition()   // a copy you can keep
```

```js
// where a muzzle child is on screen right now
const m = muzzle.getComponent("transform").getWorldPosition();
this.instantiate(Bullet, m.x, m.y);
```

World rotation of a **child** is reported in the range -PI to PI. The picture on screen is identical to the local value.

### Setting world values

```js
t.setWorldPosition(x, y, z?)     // or setWorldPosition({ x, y, z })
t.setWorldRotation(x, y, z)      // radians
```

These work out the correct local values for you under any parent, including rotated and scaled ones. On an entity with no parent they simply set the local values.

```js
// teleport a child to a point on the screen, wherever its parent is
child.getComponent("transform").setWorldPosition(500, 300);
```

---

## Scene API

| Method | Description |
|---|---|
| `scene.addEntity(entity)` | Adds the entity **and all its children**. Adding the same entity twice does nothing |
| `scene.findById(id)` | Fast id lookup (returns `null` if not found or destroyed) |
| `scene.findByName(name)` | First entity in the whole scene with that name |
| `scene.findByTag(tag)` | First entity with that tag |
| `scene.findAllByTag(tag)` | All entities with that tag |

Only children follow a parent into the scene. Adding a **child** does not add its parent, so add the parent (or add it first).

```js
// right
wall.setParent(player, false);
this.addEntity(player);          // player and wall both join

// wrong — the player was never added, so it never updates or renders
wall.setParent(player, false);
this.addEntity(wall);
```

Creating a new entity inside `setParent(TestPlayer())` makes a second player each time. Reuse the existing one with `this.findByTag("player")`.

---

## Rigidbody Rule

Physics needs to own the position of a body it moves, so:

| Child has rigidbody | Parent has rigidbody | Result |
|---|---|---|
| no | any | Follows the parent normally |
| yes | **no** | **Detached** — the parent's movement does not carry it. Physics owns its position |
| yes | yes | Follows the parent normally |

A detached body's own children still follow **it**. Adding or removing a rigidbody at runtime does not make the entity jump.

This is checked against the `"rigidbody2d"` and `"rigidbody"` component names.

---

## Recipes

### Weapon attached to the player

```js
const player = this.findByTag("player");
const gun = Gun();
gun.setParent(player, false);
gun.getComponent("transform").setPosition(30, 0);
this.addEntity(gun);
```

### Orbiting satellite

```js
const planet = Planet(400, 300);
const moon = Moon();
moon.setParent(planet, false);
moon.getComponent("transform").setPosition(120, 0);
this.addEntity(planet);

// in the planet's script
update(dt) {
    this.transform.rotation.z += dt;   // the moon circles the planet
}
```

### Pick up and drop an item

```js
// pick up — keep it where it is, then it follows the player
item.setParent(player);

// drop — keep it where it is, but it stops following
item.setParent(null);
```

### Spawn at a child's position

```js
const muzzle = this.entity.findChild("Muzzle");
const p = muzzle.getComponent("transform").getWorldPosition();
this.instantiate(Bullet, p.x, p.y);
```

### Move something between parents

```js
card.setParent(otherHand);   // keeps its place on screen, then follows the new hand
```

### Group many things under one root

```js
const squad = new Entity("Squad");
squad.addComponent("transform", new TransformComponent({ position: { x: 200, y: 200 } }));

for (let i = 0; i < 5; i++) {
    const unit = Unit(i * 60, 0);
    unit.setParent(squad, false);
}

this.addEntity(squad);          // all five units join
squad.getComponent("transform").position.x += 100;   // moves the whole group
```

### Disable a whole branch

```js
menuRoot.active = false;        // every child stops updating and drawing
```

### Walk a hierarchy

```js
function printTree(entity, depth = 0) {
    console.log("  ".repeat(depth) + entity.name);
    for (const c of entity.children) printTree(c, depth + 1);
}
printTree(this.entity.root);
```

---

## Writing Renderers and Colliders

Anything that draws or collides must read **world** values, or it will ignore the parent:

```js
const wp = t.worldPosition;
const wr = t.worldRotation;
const ws = t.worldScale;

// draw at wp.x, wp.y, rotate by wr.z, scale by ws.x / ws.y
// use Math.abs(ws.x) when computing a box width, so a mirrored scale never gives a negative size
```

`BoxRenderComponent`, `ShapeRenderer`, `SpriteComponent`, the Pixi components and `ColliderComponent` already do this. Reading `t.position` in a custom renderer would draw a child at its local offset instead of where it really is.

The `t._dirty` flag is set on a child whenever its parent changes, so existing dirty-check caching keeps working.

---

## Limits and Known Gaps

- **2D is exact; 3D is partial.** Rotation around z (`rotation.z`) is exact. `rotation.x`, `rotation.y` and `scale.z` are inherited by simple addition or multiplication — there is no full 3D matrix yet.
- **Skew is ignored.** A rotated child under a non-uniform scaled parent would skew in Unity; here it keeps a clean rotation and scale.
- **Every entity in a hierarchy needs a `transform`.** An ancestor without one breaks the chain for the entities below it.
- **Physics push-out.** `Physics2D` collision push-out still moves bodies through their local position. For a solid child collider under a rotated or scaled parent, the push-out can go the wrong way. Triggers and root bodies are not affected.
- **Cameras.** A camera parented to another entity has not been verified.
- **`fixedUpdate` and `lateUpdate`** do not check `active` or `activeInHierarchy` (same as before). `update`, rendering and culling do.
- **Recycled entities.** Entities returned to the pool get a new id. Do not keep an id after the entity is destroyed.
- **Don't edit `entity.children`** directly.

---

## Troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| Child doesn't follow the parent | The parent is not in the scene (often a second copy created by a factory call) | `this.findByTag(...)` the real one, or add the parent to the scene |
| Child doesn't follow the parent | Child has a rigidbody and the parent doesn't | Add a rigidbody to the parent, or accept that physics owns the child |
| Child doesn't follow the parent | Parent has no `transform` | Add a transform to the parent |
| Child stays at its old screen position | `keepWorld` defaults to `true` | Use `setParent(parent, false)` to treat the values as an offset |
| Child jumps when parented | You passed `keepWorld = false` | Use `true` (the default) to keep it in place |
| `setParent` returns `false` | Cycle, self-parent, destroyed target, different scene, or `undefined` | Read the console warning |
| Child never updates | The parent never joined the scene | Add the parent — it brings its children |
| Child draws in the wrong place | A custom renderer reads `t.position` | Read `t.worldPosition` instead |
| `setParent(id)` fails | The entity isn't in a scene yet, so the id can't be resolved | Add it to the scene first, or pass the entity itself |

---

## API Reference

**Entity — hierarchy**

| Member | Returns | Description |
|---|---|---|
| `setParent(parent, keepWorld = true)` | `boolean` | Parent / re-parent / un-parent (`parent` is an entity, id or `null`) |
| `detachFromParent(keepWorld = true)` | `boolean` | Un-parent |
| `addChild(child, keepWorld = true)` | `boolean` | Make `child` a child of this entity |
| `removeChild(child, keepWorld = true)` | `boolean` | Un-parent a direct child |
| `detachChildren(keepWorld = true)` | `void` | Un-parent all children |
| `getChild(index)` | `Entity \| null` | Child by index |
| `findChild(name, recursive = true)` | `Entity \| null` | Find a child by name |
| `getDescendants(out = [])` | `Entity[]` | All descendants, depth first |
| `isDescendantOf(other)` | `boolean` | Is `other` an ancestor |
| `destroy()` | `void` | Destroy this entity and all children |
| `parent` | `Entity \| null` | Parent |
| `parentId` | `number \| null` | Parent id |
| `children` | `Entity[]` | Direct children (read-only) |
| `childIds` | `number[]` | Child ids |
| `childCount` | `number` | Number of children |
| `root` | `Entity` | Topmost ancestor |
| `active` | `boolean` | Own active flag |
| `activeInHierarchy` | `boolean` | Active including all ancestors |

**TransformComponent**

| Member | Description |
|---|---|
| `position`, `rotation`, `scale` | Local values |
| `worldPosition`, `worldRotation`, `worldScale` | World values (read-only, cached) |
| `getPosition()` | Copy of local position |
| `getWorldPosition()` | Copy of world position |
| `translate(dx, dy, dz)` | Move locally |
| `setPosition(x, y, z)` / `setRotation(x, y, z)` / `setScale(x, y, z)` | Set local values |
| `setWorldPosition(x, y, z?)` | Place by world position |
| `setWorldRotation(x, y, z)` | Rotate by world rotation (radians) |
| `markDirty()` / `clearDirty()` | Renderer dirty flag |

**Scene**

| Member | Description |
|---|---|
| `addEntity(entity)` | Add an entity and its children |
| `findById(id)` | Fast lookup by id |
| `findByName(name)` / `findByTag(tag)` / `findAllByTag(tag)` | Whole-scene searches |

**Component hook**

| Hook | Description |
|---|---|
| `onParentChanged(oldParent, newParent)` | Called after the entity's parent changes |