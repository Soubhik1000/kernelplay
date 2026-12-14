# 📐 Transform Component

[← Back to README](../README.md) · [All docs](./README.md)

---

## Overview

The `TransformComponent` defines the spatial properties of an entity.

It controls an entity's position, rotation, and scale in the game world.

Every entity that needs spatial information should have a `TransformComponent`.

## Creating a Transform

Import `TransformComponent` and attach it to an entity.

```js
import {
  Entity,
  TransformComponent
} from "kernelplay-js";

const player = new Entity("Player");

player.addComponent("transform", new TransformComponent());
```

## Position

The `position` property defines the entity's location in 2D or 3D space.

```js
const player = new Entity("Player");

player.addComponent("transform", new TransformComponent({
  position: {
    x: 300,
    y: 200,
    z: 0
  }
}));
```

You can access and modify the position at runtime.

```js
const transform = player.getComponent("transform");

transform.position.x = 400;
transform.position.y = 250;
transform.position.z = 10;
```

You can also modify individual coordinates directly through the entity's transform reference.

```js
player.transform.position.x += 10;
player.transform.position.y += 10;
```

## Rotation

The `rotation` property controls the entity's orientation.

```js
player.addComponent("transform", new TransformComponent({
  rotation: 45
}));
```

Modify rotation at runtime:

```js
const transform = player.getComponent("transform");

transform.rotation = 90;
```

## Scale

The `scale` property controls the size of an entity relative to its original dimensions.

```js
player.addComponent("transform", new TransformComponent({
  scale: {
    x: 2,
    y: 2,
    z: 1
  }
}));
```

Modify scale at runtime:

```js
const transform = player.getComponent("transform");

transform.scale.x = 1.5;
transform.scale.y = 1.5;
```

## Accessing Transform

Inside a `ScriptComponent`, you can access the entity's transform directly.

```js
class PlayerController extends ScriptComponent {
  onStart() {
    this.transform = this.entity.getComponent("transform");
  }

  update(dt) {
    this.transform.position.x += 100 * dt;
  }
}
```

KernelPlay-JS also provides the `this.transform` shorthand inside `ScriptComponent`.

```js
class PlayerController extends ScriptComponent {
  update(dt) {
    this.transform.position.x += 100 * dt;
  }
}
```

## Transform Updates

Transform changes are tracked internally using dirty flags.

When position, rotation, or scale changes, the transform can be marked as dirty so the renderer knows that its spatial data needs updating.

```js
transform.position.x += 10;
```

This helps avoid unnecessary transform calculations and rendering updates.

## Complete Example

A simple entity that moves, rotates, and changes scale over time.

```js
import {
  Entity,
  TransformComponent,
  BoxRenderComponent,
  ScriptComponent
} from "kernelplay-js";

class TransformController extends ScriptComponent {
  constructor() {
    super();
    this.speed = 100;
    this.rotationSpeed = 90;
  }

  update(dt) {
    this.transform.position.x += this.speed * dt;
    this.transform.rotation += this.rotationSpeed * dt;
  }
}

const player = new Entity("Player");

player.addComponent("transform", new TransformComponent({
  position: { x: 300, y: 200, z: 0 },
  rotation: 0,
  scale: { x: 1, y: 1, z: 1 }
}));

player.addComponent("renderer", new BoxRenderComponent({
  color: "red"
}));

player.addComponent("script", new TransformController());

this.addEntity(player);
```

---

**Tip:** Use `TransformComponent` to manage spatial properties instead of manually storing position, rotation, and scale inside your scripts.