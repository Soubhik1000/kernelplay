# Physics System

[← Back to README](../README.md) · [All docs](./README.md)

---

## Overview

KernelPlay-JS supports physics simulation in both **2D and 3D environments**.

The physics system uses two main components:

- **RigidbodyComponent** – Controls physical properties such as mass, gravity, velocity, and drag.
- **ColliderComponent** – Defines the collision area of an entity and handles collision and trigger detection.

Add both components to an entity to enable physics simulation and collision interactions.

---

## RigidbodyComponent

`RigidbodyComponent` enables physics simulation for an entity. It controls how the entity responds to gravity, forces, and time scaling.

### Example

```js
const player = new Entity("Player");

player.addComponent("rigidbody", new RigidbodyComponent({
    mass: 1,
    useGravity: true
}));

scene.addEntity(player);
```

### Rigidbody Properties

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `mass` | number | `1` | Determines how the body responds to applied forces. |
| `gravityScale` | number | `1` | Multiplier applied to world gravity. |
| `isKinematic` | boolean | `false` | Makes the body script-driven, ignoring gravity and physical forces. |
| `drag` | number | `0.05` | Controls resistance that reduces velocity over time. |
| `useGravity` | boolean | `true` | Enables or disables gravity for the body. |
| `ignoreTimeScale` | boolean | `false` | Determines whether the body ignores the global or scene time scale. |
| `timeScale` | number / null | `null` | Custom physics time scale. `null` follows the global or scene time scale. |

### Working with Rigidbody

You can access the Rigidbody component through the entity and control its velocity or apply forces.

```js
const rb = player.getComponent("rigidbody");

// Set velocity
rb.velocity.x = 200;

// Apply force
rb.addForce(0, -600);

// Apply impulse
rb.addForce(0, -600, "impulse");
```

The `addForce()` method supports different force modes:

- `force` – Applies continuous force to the body.
- `impulse` – Applies an immediate impulse.

---

## ColliderComponent

`ColliderComponent` defines the collision area of an entity. It allows the physics system to detect collisions and overlapping objects.

### Example

```js
const ground = new Entity("Ground");

ground.addComponent("collider", new ColliderComponent({
    width: 800,
    height: 40
}));

scene.addEntity(ground);
```

### Collider Properties

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `width` | number | `50` | Width of the collider. |
| `height` | number | `50` | Height of the collider. |
| `isTrigger` | boolean | `false` | Enables trigger mode, detecting overlaps without physical collision response. |

### Physical Colliders

By default, colliders participate in physical collision detection.

```js
const wall = new Entity("Wall");

wall.addComponent("collider", new ColliderComponent({
    width: 100,
    height: 200
}));

scene.addEntity(wall);
```

### Trigger Colliders

Set `isTrigger: true` to detect overlapping entities without applying a physical collision response.

```js
const coin = new Entity("Coin");

coin.addComponent("collider", new ColliderComponent({
    width: 20,
    height: 20,
    isTrigger: true
}));

coin.addComponent("script", new class extends ScriptComponent {
    onTriggerEnter(other) {
        if (other.tag === "player") {
            score += 10;
            this.entity.destroy();
        }
    }
}());

scene.addEntity(coin);
```

---

## Combining Rigidbody and Collider

For a physics-enabled entity, combine `RigidbodyComponent` and `ColliderComponent`.

```js
const player = new Entity("Player");

player.addComponent("transform", new TransformComponent({
    position: { x: 400, y: 100, z: 0 }
}));

player.addComponent("rigidbody", new RigidbodyComponent({
    useGravity: true
}));

player.addComponent("collider", new ColliderComponent());

scene.addEntity(player);
```

The Rigidbody controls the physical behavior, while the Collider defines the collision area.

---

## Using Physics3D

To run your game with the 3D physics engine, initialize `MyGame` with `Physics3D`.

```js
import { Physics3D } from "kernelplay-js";

const game = new MyGame({
    physics: new Physics3D(),
    width: 800,
    height: 600,
    fps: 90
});

game.start();
```

**Note:** Choose the appropriate renderer for your game. The Rigidbody-based workflow supports both 2D and 3D environments.

---

## Controlling Physics with Scripts

You can access Rigidbody properties inside a `ScriptComponent` to implement player movement, jumping, and other gameplay mechanics.

### Example: Player Controller

```js
class PlayerController extends ScriptComponent {
    update(dt) {
        const rb = this.entity.getComponent("rigidbody");
        const speed = 200;

        // Horizontal movement
        if (Keyboard.isPressed("ArrowRight")) {
            rb.velocity.x = speed;
        }
        else if (Keyboard.isPressed("ArrowLeft")) {
            rb.velocity.x = -speed;
        }
        else {
            rb.velocity.x *= 0.8;
        }

        // Jump
        if (Keyboard.wasPressed("Space") && rb.isGrounded) {
            rb.addForce(0, -600, "impulse");
        }
    }

    onCollision(other) {
        if (other.tag === "ground") {
            // Ground collision detected
        }

        if (other.name === "Enemy") {
            other.destroy();
        }
    }
}
```

### Ground Detection

Rigidbody provides a built-in `isGrounded` property that can be used to check whether an entity is touching the ground.

```js
const rb = this.entity.getComponent("rigidbody");

if (rb.isGrounded) {
    // Player is grounded
}
```

---

## Collision Events

You can detect physical collisions using script lifecycle callbacks.

| Callback | Description |
| --- | --- |
| `onCollision(other)` | Called when a physical collision is detected. |
| `onTriggerEnter(other)` | Called when another entity enters a trigger collider. |

These callbacks allow you to implement gameplay mechanics such as collecting items, detecting ground contact, and handling enemy interactions.