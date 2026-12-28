# KernelPlayJS

A **2D/3D JavaScript game engine** that feels like Unity — but lives in your browser.
Built on an Entity–Component architecture, fast, flexible, and surprisingly fun to use.

> **v0.7.0-beta** · MIT License · Built by Soubhik Mukherjee

---

<div align="left">
  <img height="400" src="https://soubhik-rjs.github.io/kernelplay-js-demo/demoplay.gif" />
</div>
<div align="left">
  <img height="400" src="https://soubhik2.github.io/HomeLand.github.oi/Images/PerformanceM.png" />
</div>

---

## 📑 Table of Contents

- [🔴 Live Demo](#-live-demo)
- [⚡ Why KernelPlayJS?](#-why-kernelplayjs)
- [📦 Installation](#-installation)
- [🚀 Quick Start](#-quick-start)
- [📚 Documentation](#-documentation)
- [🤝 Contributing](#-contributing)
- [🔗 Links](#-links)

---

## 🔴 Live Demo
⚡ **[kernelplay-js.vercel.app](https://kernelplay-js.vercel.app/)** · 📚 **[Full Documentation](https://kernelplay-js.vercel.app/docs/)**

🏁 **[Benchmark Demo](https://soubhik-rjs.github.io/kernelplay-js-demo/examples/BenchmarkCanvas2D/)** · 👉 **[Parkour Boy Demo](https://kernelplay-js.vercel.app/examples/parkour-boy/)**

---

## ⚡ Why KernelPlayJS?

Most browser game engines either hold your hand too much or leave you drowning in boilerplate. KernelPlayJS hits the sweet spot — it handles the hard stuff so you can focus on making your game fun.

- **Entity–Component–Script** architecture — just like Unity
- **3 renderer backends** — Canvas 2D, Pixi.js, Three.js — swap with one line
- **10,000+ objects at 60 FPS** on a 7th gen i3
- **Full animation state machine** — triggers, transitions, crossfades
- **Zero config** object pooling, spatial grid, frustum culling

### TypeScript Support

`kernelplay-js` ships with TypeScript declarations (`index.d.ts`) out of the box—no `@types` package required. Import classes, components, and utilities directly in `.ts` or `.tsx` files with full editor autocomplete and type checking.

---
## 📦 Installation

```bash
npm install kernelplay-js
```

Or use a CDN:

```html
<script type="importmap">
{
  "imports": {
    "kernelplay-js": "https://cdn.jsdelivr.net/npm/kernelplay-js/dist/kernelplay.es.js"
  }
}
</script>
```

### External Renderer Plugins

```bash
npm install @kernelplay/pixi-renderer   # GPU-accelerated 2D sprites & effects
npm install @kernelplay/three-renderer   # Full 3D — lights, meshes, shadows
```
#### External Renderer Plugins Documentation
**[@kernelplay/pixi-renderer](https://www.npmjs.com/package/@kernelplay/pixi-renderer)** <br>
**[@kernelplay/three-renderer](https://www.npmjs.com/package/@kernelplay/three-renderer)**

---
## 🚀 Quick Start
### Procedural Approach
```js
import { Game, Scene, Entity, TransformComponent, BoxRenderComponent, CameraComponent, ScriptComponent, Keyboard, KeyCode} from "kernelplay-js";

// function base
const game = new Game({width: 800, height: 600, fps: 60});

const camera = new Entity("MainCamera");

camera.addComponent("transform", new TransformComponent({ position: { x: 400, y: 300, z: 0 } }));
camera.addComponent("camera", new CameraComponent({width: game.config.width, height: game.config.height, isPrimary: true}));

const myScript = {
  onStart() {
    console.log(this);
    this.transform = this.entity.getComponent("transform");
    this.speed = 200;
  },
  update(dt) {
    if(Keyboard.isPressed(KeyCode.W) || Keyboard.isPressed(KeyCode.ArrowUp)){
      this.transform.position.y -= this.speed*dt;
    }
    if(Keyboard.isPressed(KeyCode.S) || Keyboard.isPressed(KeyCode.ArrowDown)){
      this.transform.position.y += this.speed*dt;
    }
    if(Keyboard.isPressed(KeyCode.A) || Keyboard.isPressed(KeyCode.ArrowLeft)){
      this.transform.position.x -= this.speed*dt;
    }
    if(Keyboard.isPressed(KeyCode.D) || Keyboard.isPressed(KeyCode.ArrowRight)){
      this.transform.position.x += this.speed*dt;
    }
  }
}

const box = new Entity();
box.addComponent("transform", new TransformComponent({ position: { x: 300, y: 200 } }));
box.addComponent("renderer", new BoxRenderComponent({ color: "red" }));
box.addComponent("script", new ScriptComponent(myScript));

const MyScene = new Scene("Main");
MyScene.addEntity(camera);
MyScene.addEntity(box);

game.sceneManager.addScene(MyScene);
game.sceneManager.startScene("Main");
game.start();
```

### Instantiated Approach
```js
import { Game, Scene, Entity, TransformComponent, BoxRenderComponent, CameraComponent, ScriptComponent, Keyboard, KeyCode} from "kernelplay-js";

class MyScene extends Scene {
  init() {
    const camera = new Entity("MainCamera");
    camera.addComponent("transform", new TransformComponent({ position: { x: 400, y: 300, z: 0 } }));
    camera.addComponent("camera", new CameraComponent({width: this.game.config.width, height: this.game.config.height, isPrimary: true}));

    const box = new Entity();
    box.addComponent("transform", new TransformComponent({ position: { x: 300, y: 200 } }));
    box.addComponent("renderer", new BoxRenderComponent({ color: "red" }));
    box.addComponent("script", new MyScript({speed: 200}));

    this.addEntity(camera);
    this.addEntity(box);
  }
}

class MyScript extends ScriptComponent{
  onStart() {
    this.transform = this.entity.getComponent("transform");
  }

  update(dt) {
    if (Keyboard.isPressed(KeyCode.W) || Keyboard.isPressed(KeyCode.ArrowUp)) {
      this.transform.position.y -= this.speed * dt;
    }
    if (Keyboard.isPressed(KeyCode.S) || Keyboard.isPressed(KeyCode.ArrowDown)) {
      this.transform.position.y += this.speed * dt;
    }
    if (Keyboard.isPressed(KeyCode.A) || Keyboard.isPressed(KeyCode.ArrowLeft)) {
      this.transform.position.x -= this.speed * dt;
    }
    if (Keyboard.isPressed(KeyCode.D) || Keyboard.isPressed(KeyCode.ArrowRight)) {
      this.transform.position.x += this.speed * dt;
    }
  }
}

class MyGame extends Game {
  init() {
    this.sceneManager.addScene(new MyScene("Main"));
    this.sceneManager.startScene("Main");
  }
}

new MyGame({ width: 800, height: 600, fps: 60 }).start();
```

---

## 📚 Documentation

<h2>🚀 Start Here</h2>
<table>
<tr>
<td width="50%" align="center"><h3>🚀 <a href="https://soubhik-rjs.github.io/kernelplay-js-demo/docs/">Getting Started</a></h3><p>Install the library and build your first game. npm, CDN, and basic setup.</p></td>
<td width="50%" align="center"><h3>🎮 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/core-concepts.md">Core Concepts</a></h3><p>Entities, components, scripts and the script lifecycle.</p></td>
</tr>
<tr>
<td align="center"><h3>🔄 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/script-lifecycle.md">Script Lifecycle</a></h3><p>onAttach, onStart, update, lateUpdate, onDestroy.</p></td>
<td align="center"><h3>▶️ <a href="https://soubhik-rjs.github.io/kernelplay-js-demo/examples/parkour-boy/">Live Examples</a></h3><p>Interactive canvas demos with full code.</p></td>
</tr>
</table>

<h2>🧩 Scenes & Entities</h2>
<table>
<tr>
<td width="50%" align="center"><h3>🎬 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/scene_management.md">Scene Management</a></h3><p>Create, load and switch between scenes.</p></td>
<td width="50%" align="center"><h3>👾 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/entity_system.md">Entity System</a></h3><p>Create, manage and destroy game entities.</p></td>
</tr>
<tr>
<td align="center"><h3>🔧 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/components.md">Components</a></h3><p>Transform, Collider, Rigidbody2D, BoxRenderer, and ScriptComponent.</p></td>
<td align="center"><h3>📐 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/transform_component.md">Transform Component</a></h3><p>Position, rotation and scale of entities.</p></td>
</tr>
<tr>
<td align="center"><h3>🌳 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/hierarchy.md">Parent-Child Hierarchy</a></h3><p>Attach entities to parents and move them together.</p></td>
<td align="center"><h3>🔌 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/helpers.md#prop-injection">Prop Injection</a></h3><p>Configure entities and components dynamically.</p></td>
</tr>
<tr>
<td align="center"><h3>🔫 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/object-pooling.md">Object Pooling</a></h3><p>Entity recycling for bullets and other short-lived objects.</p></td>
<td align="center"><h3>🔧 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/debug-system.md">Debug System</a></h3><p>UI overlay with live stats, and in-world draw layers for physics, bounds, and cameras.</p></td>
<td></td>
</tr>
</table>

<h2>🎨 Graphics & UI</h2>
<table>
<tr>
<td width="50%" align="center"><h3>🖥️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/renderers.md">Renderers</a></h3><p>Canvas 2D, Pixi.js and Three.js backends.</p></td>
<td width="50%" align="center"><h3>🔷 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/shape_renderer.md">Shape Renderer</a></h3><p>Draw basic shapes for your entities.</p></td>
</tr>
<tr>
<td align="center"><h3>🖼️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/sprite-management.md">Sprite Management</a></h3><p>Sprite sheets, atlases, and efficient sprite rendering.</p></td>
<td align="center"><h3>🎞️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/animation.md">Advanced Animation</a></h3><p>AnimationClip, AnimatorController and AnimatorComponent.</p><p><code>New in v0.3.0</code></p></td>
</tr>
<tr>
<td align="center"><h3>🎥 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/camera.md">Multiple Cameras</a></h3><p>Smooth follow, bounds, shake and switching cameras.</p><p><code>New in v0.2.3</code></p></td>
<td align="center"><h3>🪟 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/ui.md">UI System</a></h3><p>Panels, text, buttons, bars, layers and world-space labels.</p><p><code>New in v0.4.0</code></p></td>
</tr>
</table>

<h2>⚙️ Systems</h2>
<table>
<tr>
<td width="50%" align="center"><h3>⚙️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/physics.md">Physics System</a></h3><p>2D physics with collision detection, rigidbodies, and gravity.</p></td>
<td width="50%" align="center"><h3>🕹️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/input.md">Input System</a></h3><p>Unified Keyboard, Gamepad and Touch input.</p><p><code>New in v0.5.0</code></p></td>
</tr>
<tr>
<td align="center"><h3>🎵 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/audio.md">AudioSource</a></h3><p>Spatial SFX, loops, music and the AudioListener.</p><p><code>New in v0.3.1</code></p></td>
<td align="center"><h3>⏱️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/config.md">Game Configuration</a></h3><p>Container selector, frame rate and calculation rate.</p></td>
</tr>
</table>

<h2>📖 Reference</h2>
<table>
<tr>
<td width="50%" align="center"><h3>📖 <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/api-reference.md">API Reference</a></h3><p>Method tables for Entity, Scene, SceneManager, and more.</p></td>
<td width="50%" align="center"><h3>🛠️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/helpers.md">Helpers & Utilities</a></h3><p>Shorthand API, math, timers, prop injection and debug mode.</p></td>
</tr>
<tr>
<td align="center"><h3>⚡ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/performance.md">Performance</a></h3><p>Benchmarks and the techniques that keep the engine fast.</p></td>
<td align="center"><h3>🗺️ <a href="https://github.com/Soubhik1000/kernelplay/blob/master/docs/roadmap.md">Roadmap</a></h3><p>Version history and planned features.</p></td>
</tr>
</table>

---

## 🤝 Contributing

Contributions welcome — especially: audio system, particle effects, documentation, bug fixes, renderer plugins.

See [CONTRIBUTING.md](./CONTRIBUTING.md) to get started.

---

## 🔗 Links

- **GitHub:** https://github.com/Soubhik1000/kernelplay
- **NPM:** https://www.npmjs.com/package/kernelplay-js
- **Docs:** https://kernelplay-js.vercel.app/docs/
- **Discord** https://discord.gg/bHfe96EnNR

---

Built with ❤️ by **Soubhik Mukherjee** · *KernelPlayJS — Production speed, Unity feel*
