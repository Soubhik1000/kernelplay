import { Game } from "../../src/index.js";
import { MenuScene } from "./scenes/MenuScene.js";
import { Level1 } from "./scenes/Level1.js";
import { Level2 } from "./scenes/Level2.js";
import { Level3 } from "./scenes/Level3.js";
import { Level4 } from "./scenes/Level4.js";
import { BenchmarkScene } from "./scenes/BenchmarkScene.js";
import { Input } from "../../src/index.js";
import { KeyCode } from "../../src/index.js";
import { GamepadButton } from "../../src/index.js";
import { DebugOverlay } from "../../src/core/DebugOverlay.js";
import { Physics3D } from "../../src/index.js";

import { Physics2DSolver } from "../../src/core/physics/Physics2DSolver.js";
import { Physics2DRigid } from "../../src/core/physics/Physics2DRigid.js";
import { Physics2DOBB } from "../../src/core/physics/Physics2DOBB.js";

// import { WebGL2DRenderer } from "../../src/index.js";
// import { ThreeRenderer } from "../../src/index.js";

// ---------------------------
// Main Game
// ---------------------------
class MyGame extends Game {
  init() {
    this.sceneManager.addScene(new MenuScene("Menu"));
    this.sceneManager.addScene(new Level1("Level1"));
    this.sceneManager.addScene(new Level2("Level2"));
    this.sceneManager.addScene(new Level3("Level3"));
    this.sceneManager.addScene(new Level4("Level4"));
    this.sceneManager.addScene(new BenchmarkScene("Benchmark"));

    // this.sceneManager.startScene("Level1");
    // this.sceneManager.startScene("Level2");
    // this.sceneManager.startScene("Level3");
    // this.sceneManager.startScene("Level4");
    this.sceneManager.startScene("Benchmark");
    // this.sceneManager.startScene("Menu");

  }
}

// Input.registerAction("go", {
//   keys: [KeyCode.Z, KeyCode.X],
//   buttons: [GamepadButton.X, GamepadButton.RB],
// });


// ---------------------------
// Start the game
// ---------------------------
const game = new MyGame({
  // renderer: new WebGL2DRenderer(),
  // renderer: new ThreeRenderer(),
  // physics: new Physics3D,
  // physics: new Physics2DSolver,
  // physics: new Physics2DRigid,
  // physics: new Physics2DOBB,
  width: 800,
  height: 600,
  fps: 60,
  // calcRate: 60,
  fixedRate: 60,
  backgroundColor: "#eeeeee",
  // debugPhysics: true,
  debugCameras: false,
  debugBounds: false,
  inputConfig: './input.config.json',
  debugConfig: './debug.config.json',
  container: "#game-container",
  debug: true,
});

await game.audio.loadAll([
  './assets/jump.mp3',
  './assets/run.mp3',
  // "music/theme.mp3",
]);

// await Input.loadConfig("./input.config.json");
// await DebugOverlay.loadConfig("./debug.config.json");

game.start();
