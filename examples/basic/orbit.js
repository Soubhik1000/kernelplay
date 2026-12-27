import { Game, Scene, Entity, TransformComponent, BoxRenderComponent, ShapeRenderer, CameraComponent, ScriptComponent, Keyboard, KeyCode} from "kernelplay-js";
import { ColliderComponent } from "kernelplay-js";

class MyScene extends Scene {
  init() {
    const camera = new Entity("MainCamera");
    camera.addComponent("transform", new TransformComponent({ position: { x: 400, y: 300, z: 0 } }));
    camera.addComponent("camera", new CameraComponent({width: this.game.config.width, height: this.game.config.height, isPrimary: true}));

    const planet = new Entity();
    planet.addComponent("transform", new TransformComponent({ position: { x: 400, y: 300 } }));
    planet.addComponent("renderer", new ShapeRenderer({
        shape: "circle",
        radius: 50,
        color: "#ffd000"
    }));
    planet.addComponent("script", new MyScript({speed: 0.5}));

    const planetOrbit_1 = new Entity();
    planetOrbit_1.addComponent("transform", new TransformComponent({ position: { x: 0, y: -200 } }));
    planetOrbit_1.addComponent("renderer", new ShapeRenderer({
        shape: "circle",
        radius: 30,
        color: "#065d06"
    }));
    planetOrbit_1.addComponent("script", new MyScript({speed: 2}));
    planetOrbit_1.setParent(planet); 

    const planetOrbit_2 = new Entity();
    planetOrbit_2.addComponent("transform", new TransformComponent({ position: { x: 0, y: 70 } }));
    planetOrbit_2.addComponent("renderer", new ShapeRenderer({
        shape: "circle",
        radius: 20,
        color: "#087680"
    }));
    planetOrbit_2.addComponent("script", new MyScript({speed: 8}));
    planetOrbit_2.setParent(planetOrbit_1);


    this.addEntity(camera);
    this.addEntity(planet);
    this.addEntity(planetOrbit_1);
    this.addEntity(planetOrbit_2);
  }
}

class MyScript extends ScriptComponent{
  onStart() {
    this.transform = this.entity.getComponent("transform");
    // this.speed = 1;
  }

  update(dt) {
    this.transform.rotation.z += this.speed * dt;
  }
}

class MyGame extends Game {
  init() {
    this.sceneManager.addScene(new MyScene("Main"));
    this.sceneManager.startScene("Main");
  }
}

new MyGame({ width: 800, height: 600, fps: 60, debug: true, debugPhysics: true, debugBounds: true }).start();