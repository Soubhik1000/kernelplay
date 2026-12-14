# 🎬 Scene Management

[← Back to README](../README.md) · [All docs](./README.md)

---

## Creating a Scene

A scene represents an independent part of your game, such as a main menu, gameplay level, or game over screen.

Create a scene by extending `Scene` and implementing its `init()` method.

```js
import { Scene, Entity, TransformComponent, BoxRenderComponent } from "kernelplay-js";

class MainScene extends Scene {
  init() {
    const box = new Entity("Player");

    box.addComponent("transform", new TransformComponent({
      position: { x: 300, y: 200 }
    }));

    box.addComponent("renderer", new BoxRenderComponent({
      color: "red"
    }));

    this.addEntity(box);
  }
}
```

## Scene Registration

Register scenes using `sceneManager.addScene()`.

```js
this.sceneManager.addScene(new MainScene("Main"));
this.sceneManager.addScene(new GameScene("Game"));
this.sceneManager.addScene(new MenuScene("Menu"));
```

## Starting a Scene

Use `startScene()` to start a registered scene.

```js
this.sceneManager.startScene("Main");
```

Starting a scene calls its `init()` method and initializes its entities.

## Switching Scenes

You can switch between scenes using `startScene()`.

```js
class MenuScene extends Scene {
  init() {
    // Menu setup
  }
}

class GameScene extends Scene {
  init() {
    // Gameplay setup
  }
}

class MenuScript extends ScriptComponent {
  update(dt) {
    if (Keyboard.wasPressed(KeyCode.Enter)) {
      this.scene.game.sceneManager.startScene("Game");
    }
  }
}
```

## Accessing the Current Scene

Inside a `ScriptComponent`, you can access the current scene through `this.scene`.

```js
class MyScript extends ScriptComponent {
  update(dt) {
    const scene = this.scene;

    console.log(scene);
  }
}
```

## Entity Management

Scenes provide methods to manage their entities.

```js
// Add an entity to the current scene
this.addEntity(entity);

// Find an entity by tag
const player = this.findByTag("Player");

// Find all entities with a specific tag
const enemies = this.findAllByTag("Enemy");
```

You can also access the scene's game instance.

```js
this.game
```

## Complete Example

A simple game with two scenes and keyboard-based scene switching.

```js
import {
  Game,
  Scene,
  Entity,
  TransformComponent,
  BoxRenderComponent,
  ScriptComponent,
  Keyboard,
  KeyCode
} from "kernelplay-js";

class MenuScene extends Scene {
  init() {
    const player = new Entity("Player");

    player.addComponent("transform", new TransformComponent({
      position: { x: 300, y: 200 }
    }));

    player.addComponent("renderer", new BoxRenderComponent({
      color: "red"
    }));

    player.addComponent("script", new SceneSwitchScript());

    this.addEntity(player);
  }
}

class GameScene extends Scene {
  init() {
    const box = new Entity("GameObject");

    box.addComponent("transform", new TransformComponent({
      position: { x: 400, y: 300 }
    }));

    box.addComponent("renderer", new BoxRenderComponent({
      color: "blue"
    }));

    this.addEntity(box);
  }
}

class SceneSwitchScript extends ScriptComponent {
  update(dt) {
    if (Keyboard.wasPressed(KeyCode.Space)) {
      this.game.sceneManager.startScene("Game");
    }
  }
}

class MyGame extends Game {
  init() {
    this.sceneManager.addScene(new MenuScene("Menu"));
    this.sceneManager.addScene(new GameScene("Game"));

    this.sceneManager.startScene("Menu");
  }
}

new MyGame({
  width: 800,
  height: 600,
  fps: 60
}).start();
```

---

**Tip:** Use separate scenes to organize different parts of your game. For example, keep your main menu, gameplay, and game over screens in separate scenes.