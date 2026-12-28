
# Components

[← Back to README](../README.md) · [All docs](./README.md)

---

Components are the building blocks of entities in KernelPlay-JS. Each component provides a specific functionality, such as handling transforms, rendering, physics, animation, audio, or custom game logic.

KernelPlay-JS follows a component-based architecture, allowing you to combine multiple components on a single entity to create complex game objects.

This page provides an overview of the available components, their purpose, and basic usage examples. Each section also includes a link to its full documentation for more detailed information.

## Component Overview

| Component | Description | Documentation |
|---|---|---|
| [TransformComponent](#transformcomponent) | Controls position, rotation, and scale. | [Full Docs](./transform_component.md) |
| [CameraComponent](#cameracomponent) | Controls the game camera and target following. | [Full Docs](./camera.md) |
| [ColliderComponent](#collidercomponent) | Handles collision detection and triggers. | [Full Docs](./physics.md#collidercomponent) |
| [RigidbodyComponent](#rigidbodycomponent) | Provides physics simulation. | [Full Docs](./physics.md#rigidbodycomponent) |
| [BoxRenderComponent](#boxrendercomponent) | Renders filled rectangles. | [Full Docs](#boxrendercomponent) |
| [ShapeRenderer](#shaperenderer) | Renders basic geometric shapes. | [Full Docs](./shape_renderer.md) |
| [SpriteComponent](#spritecomponent) | Renders image-based sprites. | [Full Docs](./sprite-management.md) |
| [AnimatorComponent](#animatorcomponent) | Controls entity animations. | [Full Docs](./animation.md) |
| [AudioSource](#audiosource) | Plays audio clips. | [Full Docs](./audio.md) |
| [AudioListener](#audiolistener) | Defines the spatial audio listening position. | [Full Docs](./audio.md#-audiolistener--attach-to-camera-entity) |
| [ScriptComponent](#scriptcomponent) | Adds custom entity behavior. | [Full Docs](./script-lifecycle.md) |

---

# Core Components

Core components provide essential functionality for entities, including their position in the game world and the camera used to view it.

## TransformComponent

The `TransformComponent` controls the position, rotation, and scale of an entity in world space.

It is one of the most fundamental components in KernelPlay-JS because other systems use transform information to determine where an entity exists and how it is oriented.

**Available properties:**
- `position` – Controls the entity's position (`x`, `y`, `z`).
- `rotation` – Controls rotation around each axis.
- `scale` – Controls the entity's size along each axis.

**Example:**

```js
import { TransformComponent } from "kernelplay-js";

entity.addComponent("transform", new TransformComponent({
  position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  scale: { x: 1, y: 1, z: 1 }
}));

// Access later
const t = entity.getComponent("transform");
t.position.x += 5;
t.rotation.z += 0.01;
```

You can access and modify transform properties directly at runtime. For example, changing `position.x` moves the entity along the X axis, while modifying `rotation.z` rotates it around the Z axis.

**Full Documentation:** [TransformComponent](./transform_component.md)

---

## CameraComponent

The `CameraComponent` controls which part of the game world is visible on the screen.

It supports camera following, configurable follow speed, offsets, and world boundaries. You can use it to create side-scrolling cameras, top-down cameras, and other camera systems.

**Example:**

```js
import { CameraComponent } from "kernelplay-js";

entity.addComponent("camera", new CameraComponent({
    width: this.game.config.width,
    height: this.game.config.height,

    // 🔥 Follow system
    target: player,
    followSpeed: 5,

    // Offset from target
    offset: { x: 0, y: -50, z: 0 },

    // Level bounds (prevents showing outside world)
    bounds: {
    minX: 0,
    maxX: 2000,
    minY: 0,
    maxY: 1500
    },

    isPrimary: true
}));
```

**Configuration overview:**
- `width` / `height` – Camera viewport dimensions.
- `target` – Entity the camera should follow.
- `followSpeed` – Controls how quickly the camera follows its target.
- `offset` – Adds a positional offset relative to the target.
- `bounds` – Restricts camera movement within the level boundaries.
- `isPrimary` – Marks the camera as the primary camera.

**Full Documentation:** [Camera System](./camera.md)

---

# Physics Components

Physics components allow entities to interact with the game world through collision detection and physical simulation.

You can combine colliders and rigidbodies to create objects that respond to collisions, gravity, and forces.

## ColliderComponent

The `ColliderComponent` enables collision detection for an entity.

It supports both solid colliders and trigger-based colliders. Solid colliders participate in collision interactions, while trigger colliders detect overlaps without applying physics push.

**Example:**

```js
import { ColliderComponent } from "kernelplay-js";

entity.addComponent("collider", new ColliderComponent({
  width: 50,
  height: 50,
  isTrigger: false,   // true = trigger events only, no physics push
  offset: { x: 0, y: 0 }
}));
```

**Configuration overview:**
- `width` – Collider width.
- `height` – Collider height.
- `isTrigger` – Enables trigger-only collision detection when set to `true`.
- `offset` – Adjusts the collider position relative to the entity.

Colliders are useful for player boundaries, walls, obstacles, interaction zones, and other objects that require collision detection.

**Full Documentation:** [ColliderComponent](./physics.md#collidercomponent)

---

## RigidbodyComponent

The `RigidbodyComponent` adds physics simulation to an entity.

It provides properties such as mass, gravity, velocity, and drag, allowing entities to participate in physics-based gameplay.

**Example:**

```js
import { RigidbodyComponent } from "kernelplay-js";

entity.addComponent("rigidbody", new RigidbodyComponent({
  mass: 1,
  gravityScale: 1,
  isKinematic: false,  // kinematic = not affected by gravity/forces
  drag: 0.05,
  useGravity: true
}));

// Manipulate at runtime
const rb = entity.getComponent("rigidbody");
rb.velocity.x = 200;
rb.addForce({ x: 0, y: -500 });  // impulse upward
```

**Configuration overview:**
- `mass` – Defines the object's mass.
- `gravityScale` – Controls the gravity multiplier.
- `isKinematic` – Prevents the body from being affected by gravity and forces.
- `drag` – Controls movement resistance.
- `useGravity` – Enables or disables gravity.

You can also modify velocity and apply forces at runtime to control how an entity moves.

**Full Documentation:** [RigidbodyComponent](./physics.md#rigidbodycomponent)

---

# Rendering Components

Rendering components determine how entities appear on the screen.

KernelPlay-JS provides multiple rendering components for different purposes, from simple shapes for prototyping to image-based sprites for actual game assets.

## BoxRenderComponent

The `BoxRenderComponent` renders a filled rectangle.

It is particularly useful during prototyping and testing when you need a simple visual representation without loading external image assets.

**Example:**

```js
import { BoxRenderComponent } from "kernelplay-js";

entity.addComponent("renderer", new BoxRenderComponent(
  { color: "red", zIndex: 99 }
));
```

**Configuration overview:**
- `color` – Sets the rectangle color.
- `zIndex` – Controls the rendering order.

**Full Documentation:** [Rendering System](./shape_renderer.md)

---

## ShapeRenderer

The `ShapeRenderer` allows you to render basic geometric shapes.

It is useful for creating simple visual objects, debugging, prototyping, and other situations where external image assets are unnecessary.

**Example:**

```js
import { ShapeRenderer } from "kernelplay-js";

entity.addComponent("renderer", new ShapeRenderer({
  shape: "rect",
  width: 64,
  height: 32,
  color: 0x4488ff,
}));
```

**Configuration overview:**
- `shape` – Specifies the shape type.
- `width` / `height` – Defines the shape dimensions.
- `color` – Sets the shape color.

**Full Documentation:** [Rendering System](./shape_renderer.md)

---

## SpriteComponent

The `SpriteComponent` renders image assets as sprites.

Use it to display player characters, enemies, backgrounds, objects, and other graphical assets in your game.

**Example:**

```js
import { SpriteComponent } from "kernelplay-js";

entity.addComponent("renderer", new SpriteComponent({
  image: "./assets/player.png",
  width: 64,
  height: 64
}));
```

**Configuration overview:**
- `image` – Path to the image asset.
- `width` / `height` – Defines the sprite dimensions.

**Full Documentation:** [Rendering System](./sprite-management.md)

---

# Animation Components

Animation components allow you to control animated entities and manage their animation playback.

## AnimatorComponent

The `AnimatorComponent` connects an entity to an animation controller.

It allows you to manage animations through an `AnimatorController`, including automatic playback and playback speed control.

**Example:**

```js
import { AnimatorComponent } from "kernelplay-js";

entity.addComponent("animator", new AnimatorComponent({
  controller:       myController,  // AnimatorController instance
  autoPlay:         true,          // enter entryState on init()
  speed:            1.0,           // global playback speed multiplier
}));
```

**Configuration overview:**
- `controller` – AnimatorController instance containing animation states and transitions.
- `autoPlay` – Automatically enters the entry state during initialization.
- `speed` – Global animation playback speed multiplier.

**Full Documentation:** [Animation System](./animation.md)

---

# Audio Components

Audio components provide sound playback and spatial audio functionality.

KernelPlay-JS uses two main audio components: `AudioSource` and `AudioListener`.

## AudioSource

The `AudioSource` component allows an entity to play audio clips.

You can configure multiple audio clips, select which clip to play, enable looping, and control playback volume.

**Example:**

```js
import { AudioSource } from "kernelplay-js";

entity.addComponent("audio", new AudioSource({
    clips: {
        ambient: './assets/fire_crackle.mp3',
    },
    clip:        'ambient',
    loop:        true,
    playOnStart: true,
    volume:      0.6,
}));
```

**Configuration overview:**
- `clips` – Collection of available audio clips.
- `clip` – Selects the audio clip to play.
- `loop` – Enables continuous playback.
- `playOnStart` – Automatically starts playback when the component initializes.
- `volume` – Controls audio volume.

**Full Documentation:** [Audio System](./audio.md)

---

## AudioListener

The `AudioListener` defines the listening position used for spatial audio.

It is typically attached to the camera so that audio is evaluated relative to what the player sees.

**Example:**

```js
// AudioListener goes on the camera so spatial audio
// is always relative to what the player sees

camera.addComponent("listener", new AudioListener());
```

This is particularly useful for games where sound volume changes depending on the distance between an audio source and the listener.

**Full Documentation:** [Audio System](./audio.md#-audiolistener--attach-to-camera-entity)

---

# Scripting Components

Scripting components allow you to extend entity functionality with your own game logic.

## ScriptComponent

The `ScriptComponent` allows you to attach custom behaviors to an entity.

You can extend `ScriptComponent` and implement lifecycle methods to control how your entity behaves during gameplay.

**Example:**

```js
import { ScriptComponent } from "kernelplay-js";

class Spinner extends ScriptComponent {
  update(dt) {
    const t = this.entity.getComponent("transform");
    t.rotation.z += this.speed * dt; // 2 radians/sec
  }
}

entity.addComponent("script", new Spinner({speed: 2}));
```

In this example, the `Spinner` script continuously rotates the entity using the frame delta time.

Scripts are useful for implementing player movement, enemy AI, gameplay mechanics, interactive objects, and other custom behaviors.

**Full Documentation:** [Script Lifecycle](./script-lifecycle.md) 

---

# Related Documentation

Explore other KernelPlay-JS systems to understand how components work together.

- [Getting Started](https://soubhik-rjs.github.io/kernelplay-js-demo/docs/getting-started/)
- [Entity System](./entity_system.md)
- [Scene Management](./scene_management.md)
- [Camera System](./camera.md)
- [Physics System](./physics.md)
- [Rendering System](./renderers.md)
- [Animation System](./animation.md)
- [Audio System](./audio.md)
- [Script Lifecycle](./script-lifecycle.md)

---

[← Back to README](../README.md) · [All docs](./README.md)
