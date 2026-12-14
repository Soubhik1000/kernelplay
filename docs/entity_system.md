# 🧩 Entity System

[← Back to README](../README.md) · [All docs](./README.md)

---

## Creating Entities

Entities are the basic building blocks of a KernelPlay-JS game. Every game object, such as a player, enemy, projectile, or environment object, can be represented by an `Entity`.

Create an entity using the `Entity` class.

```js
import { Entity } from "kernelplay-js";

const player = new Entity("Player");
const enemy = new Entity("Enemy");
const bullet = new Entity("Bullet");
```

The entity name is optional.

```js
const entity = new Entity();
```

## Entity Properties

Every entity provides built-in properties for identification and management.

```js
entity.name       // Entity name
entity.tag        // Entity tag (default: "Untagged")
entity.layer      // Entity layer (default: 0)
entity.active     // Whether the entity is active
entity.started    // Whether the entity has started
entity.scene      // Scene the entity belongs to
entity.game       // Game instance
entity.transform  // Transform component
```

## Tags

Tags help identify and organize entities. They are especially useful for finding players, enemies, walls, and other game objects.

```js
const player = new Entity("Player");
player.tag = "Player";

const enemy = new Entity("Enemy");
enemy.tag = "Enemy";
```

Find entities by tag through the current scene.

```js
const player = this.findByTag("Player");
const enemies = this.findAllByTag("Enemy");
```

## Layers

Layers allow you to organize entities into different groups.

```js
const player = new Entity("Player");
player.layer = 0;

const enemy = new Entity("Enemy");
enemy.layer = 1;

const background = new Entity("Background");
background.layer = 2;
```

Layers can be useful for organizing rendering and collision-related systems.

## Adding Components

KernelPlay-JS uses a component-based entity architecture.

Components add functionality to entities without requiring separate entity classes.

Use `addComponent()` to attach a component.

```js
import {
  Entity,
  TransformComponent,
  BoxRenderComponent
} from "kernelplay-js";

const player = new Entity("Player");

player.addComponent("transform", new TransformComponent({
  position: { x: 300, y: 200 }
}));

player.addComponent("renderer", new BoxRenderComponent({
  color: "red"
}));
```

## Getting Components

Use `getComponent()` to retrieve a component by its registered key.

```js
const transform = player.getComponent("transform");
const renderer = player.getComponent("renderer");
```

You can then access and modify component properties.

```js
transform.position.x += 10;
transform.position.y += 10;
```

## Removing Components

Use the component management API supported by your entity implementation to remove components.

## Entity Activation

The `active` property controls whether an entity is active.

```js
player.active = false; // Deactivate
player.active = true;  // Activate
```

Use this to enable or disable game objects during gameplay.

## Destroying Entities

Use `destroy()` to destroy an entity.

```js
player.destroy();
```

Inside a `ScriptComponent`, you can use the shorthand:

```js
this.destroy();
```

## Entity Lifecycle

Entities have a lifecycle that controls their initialization.

- **Creation:** An entity is instantiated using `new Entity()`.
- **Component Setup:** Components are attached using `addComponent()`.
- **Scene Registration:** The entity is added to a scene using `addEntity()`.
- **Start:** The entity and its components are initialized.
- **Update:** Active game logic runs through its components.
- **Destroy:** The entity is removed from gameplay.

Example:

```js
const player = new Entity("Player");

player.addComponent("transform", new TransformComponent());
player.addComponent("renderer", new BoxRenderComponent());

this.addEntity(player);
```

## Complete Example

A simple player entity with a movement script.

```js
import {
  Entity,
  TransformComponent,
  BoxRenderComponent,
  ScriptComponent,
  Keyboard,
  KeyCode
} from "kernelplay-js";

class PlayerController extends ScriptComponent {
  constructor() {
    super();
    this.speed = 200;
  }

  onStart() {
    this.transform = this.entity.getComponent("transform");
  }

  update(dt) {
    if (Keyboard.isPressed(KeyCode.W)) {
      this.transform.position.y -= this.speed * dt;
    }

    if (Keyboard.isPressed(KeyCode.S)) {
      this.transform.position.y += this.speed * dt;
    }

    if (Keyboard.isPressed(KeyCode.A)) {
      this.transform.position.x -= this.speed * dt;
    }

    if (Keyboard.isPressed(KeyCode.D)) {
      this.transform.position.x += this.speed * dt;
    }
  }
}

const player = new Entity("Player");

player.tag = "Player";
player.layer = 0;

player.addComponent("transform", new TransformComponent({
  position: { x: 300, y: 200 }
}));

player.addComponent("renderer", new BoxRenderComponent({
  color: "red"
}));

player.addComponent("script", new PlayerController());

this.addEntity(player);
```

---

**Tip:** Keep entities focused on representing game objects and use components to define their behavior. This makes your game easier to extend, maintain, and organize.