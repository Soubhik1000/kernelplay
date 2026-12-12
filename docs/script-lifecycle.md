# Script Lifecycle

KernelPlay-JS provides a lifecycle system through `ScriptComponent`. Lifecycle methods allow scripts to respond to entity initialization, frame updates, physics events, collisions, and destruction.

Each lifecycle method serves a specific purpose and is called automatically by the engine when its corresponding event occurs.

[← Back to README](../README.md) · [All docs](./README.md)

## Table of Contents

- [Importing ScriptComponent](#importing-scriptcomponent)
- [Initialization Lifecycle](#initialization-lifecycle)
  - [onAttach()](#1-onattach)
  - [onStart()](#2-onstart)
  - [start()](#3-start)
- [Update Lifecycle](#update-lifecycle)
  - [update(dt)](#4-updatedt)
  - [fixedUpdate(dt)](#5-fixedupdatedt)
  - [lateUpdate(dt)](#6-lateupdatedt)
- [Collision and Trigger Events](#collision-and-trigger-events)
  - [onCollision(other)](#7-oncollisionother)
  - [onTriggerEnter(other)](#8-ontriggerenterother)
  - [onTriggerExit(other)](#9-ontriggerexitother)
- [Destruction Lifecycle](#destruction-lifecycle)
  - [onDestroy()](#10-ondestroy)
- [Execution Order](#execution-order)
- [Full Lifecycle Example](#full-lifecycle-example)
- [Lifecycle Reference](#lifecycle-reference)

---

[Continue with the lifecycle documentation below...]

---

## Importing ScriptComponent

To create a custom script, extend `ScriptComponent`.

```js
import { ScriptComponent } from "kernelplay-js";

class PlayerController extends ScriptComponent {
    // Lifecycle methods
}
```

Attach the script to an entity:

```js
const player = new Entity("Player");

player.addComponent("script", new PlayerController());

scene.addEntity(player);
```

---

## Initialization Lifecycle

### 1. onAttach()

Called once when the script component is attached to an entity and initialized.

Use this method to initialize script-level variables and prepare the component.

**Example:**

```js
onAttach() {
    console.log("Script attached");

    this.speed = 150;
    this.health = 100;
}
```

### 2. onStart()

Called once before the script's first `update()` execution.

Use this method for initialization that requires the entity and its components to be ready.

**Example:**

```js
onStart() {
    this.rb = this.entity.getComponent("rigidbody");
    this.transform = this.entity.getComponent("transform");

    console.log("Player initialized");
}
```

### 3. start()

Called once after `onStart()` and the first `update()` execution.

Use this method for operations that should happen after the initial update.

**Example:**

```js
start() {
    super();
    console.log("Player started moving");
}
```

---

## Update Lifecycle

### 4. update(dt)

Called every frame.

The `dt` parameter represents the frame delta time in seconds. Use it to implement movement, input handling, animations, and other frame-based gameplay logic.

**Example:**

```js
update(dt) {
    const transform = this.entity.getComponent("transform");

    transform.position.x += this.speed * dt;
}
```

### 5. fixedUpdate(dt)

Called during fixed physics updates.

Use this method for physics-related logic that should run at a fixed timestep rather than once per rendered frame.

**Example:**

```js
fixedUpdate(dt) {
    const rb = this.entity.getComponent("rigidbody");

    if (rb) {
        // Physics-related logic
    }
}
```

### 6. lateUpdate(dt)

Called after all entities have completed their regular `update()` execution.

Useful for operations that depend on other entities having already updated, such as camera following and position synchronization.

**Example:**

```js
lateUpdate(dt) {
    const camera = this.entity.getComponent("camera");

    if (camera) {
        // Update camera-related logic
    }
}
```

---

## Collision and Trigger Events

These methods allow scripts to respond to physical collisions and trigger overlaps.

### 7. onCollision(other)

Called when the entity experiences a collision with another solid collider.

The `other` parameter references the other entity involved in the collision.

**Example:**

```js
onCollision(other) {
    if (other.tag === "spike") {
        this.health -= 10;
    }

    console.log("Collision with:", other.name);
}
```

### 8. onTriggerEnter(other)

Called when another entity enters a trigger collider.

Trigger colliders use `isTrigger: true` and detect overlaps without physical collision response.

**Example:**

```js
onTriggerEnter(other) {
    if (other.tag === "checkpoint") {
        console.log("Checkpoint reached!");
        this.savePosition();
    }
}
```

### 9. onTriggerExit(other)

Called when another entity exits a trigger collider.

**Example:**

```js
onTriggerExit(other) {
    console.log("Exited trigger:", other.name);
}
```

---

## Destruction Lifecycle

### 10. onDestroy()

Called when the entity is destroyed using `entity.destroy()` or when its scene is unloaded.

Use this method to clean up resources, stop custom processes, and release references.

**Example:**

```js
onDestroy() {
    console.log("Player destroyed");

    // Clean up custom resources
    this.speed = 0;
}
```

---

## Execution Order

The following describes the intended lifecycle sequence for a script:

### Initialization (once)

1. `onAttach()` – Script is attached and initialized.
2. `onStart()` – Called before the first `update()`.
3. `update(dt)` – First frame update.
4. `start()` – Called after the first update.

### Runtime (repeated)

5. `fixedUpdate(dt)` – Fixed physics update.
6. `update(dt)` – Frame update.
7. `lateUpdate(dt)` – Runs after all regular entity updates.
8. `onCollision(other)` – Collision event.
9. `onTriggerEnter(other)` – Trigger entry event.
10. `onTriggerExit(other)` – Trigger exit event.

### Destruction (once)

11. `onDestroy()` – Called when the entity is destroyed or its scene is unloaded.

**Note:** Physics updates and collision events depend on the physics simulation. Their exact position relative to frame updates depends on the engine's update loop and physics scheduling.

---

## Full Lifecycle Example

The following example demonstrates how multiple lifecycle methods can be combined in one script.

```js
import { ScriptComponent } from "kernelplay-js";

class PlayerController extends ScriptComponent {

    onAttach() {
        this.speed = 150;
        this.health = 100;
    }

    onStart() {
        this.transform = this.entity.getComponent("transform");
        this.rb = this.entity.getComponent("rigidbody");
    }

    start() {
        console.log("Player started");
    }

    update(dt) {
        this.transform.position.x += this.speed * dt;
    }

    fixedUpdate(dt) {
        // Physics-related logic
    }

    lateUpdate(dt) {
        // Camera or synchronization logic
    }

    onCollision(other) {
        if (other.tag === "spike") {
            this.health -= 10;
        }
    }

    onTriggerEnter(other) {
        if (other.tag === "checkpoint") {
            console.log("Checkpoint reached!");
        }
    }

    onTriggerExit(other) {
        console.log("Exited:", other.name);
    }

    onDestroy() {
        console.log("Player cleanup");
    }
}
```

Attach it to an entity:

```js
const player = new Entity("Player");

player.addComponent("script", new PlayerController());

scene.addEntity(player);
```

---

## Lifecycle Reference

| Method | Execution | Purpose |
| --- | --- | --- |
| `onAttach()` | Once | Script attachment and initialization |
| `onStart()` | Once | Pre-first-update initialization |
| `start()` | Once | Post-first-update initialization |
| `update(dt)` | Every frame | Gameplay and input logic |
| `fixedUpdate(dt)` | Fixed timestep | Physics-related logic |
| `lateUpdate(dt)` | Every frame | Post-update logic |
| `onCollision(other)` | Collision event | Solid collision handling |
| `onTriggerEnter(other)` | Trigger entry | Overlap entry handling |
| `onTriggerExit(other)` | Trigger exit | Overlap exit handling |
| `onDestroy()` | Once | Cleanup and resource release |

**Tip:** You don't need to implement every lifecycle method. Override only the methods your script actually needs.