import { Scene } from "../../../src/core/Scene.js";
import { TestPlayer } from "../prefabs/TestPlayer.js"
import { Wall } from "../prefabs/Wall.js";
import { CameraComponent, Entity, TransformComponent, AudioListener, UIJoystick, UIText } from "../../../src/index.js";

export class Level2 extends Scene {
  init() {
    console.log("scn");
    
    const camera = new Entity("MainCamera");
    camera.id = 100;
    camera.addComponent("transform", new TransformComponent({
      position: { x: 400, y: 300, z: 10 }
    }));
    camera.addComponent("audioListener", new AudioListener());
    camera.addComponent("camera", new CameraComponent({
      width: 800,
      height: 600,
      isPrimary: true,
      // target: player,
    }));

    let t = false;
    this.addEntity(camera);
    let player = new TestPlayer()
    this.addEntity(player);
    // this.spawn(TestPlayer)

    // const player = TestPlayer();
    // const player = this.findByTag("player");
    // const player = 2;

    console.log(player);
    let wall = new Wall(100, 100, true)
    // let wall = new Wall(10, 10, t)
    // wall.setParent(player, false);
    
    let wall1 = new Wall(300, 100, true)
    // wall1.setParent(wall, false);
    
    // this.addEntity(wall);
    // this.addEntity(wall1);

    // wall.setParent(2, false);

    this.addEntity(new Wall(100, 200, t));
    this.addEntity(new Wall(400, 200, t));
    this.addEntity(new Wall(300, 400, t));

    

    const label = this.game.ui.add(new UIText({
      text: "Score: 0", anchor: "topLeft", offset: { x: 20, y: 20 },
      style: { textColor: "#000000", fontSize: 18, fontWeight: "bold" },
    }));

    // this.game.ui.add(new UIText({
    //   text: "Score: 0", anchor: "center", offset: { x: 0, y: 0 },
    //   style: { textColor: "#000000", fontSize: 18, fontWeight: "bold" },
    // }));

    this.game.ui.add(new UIJoystick({
      anchor: "center", 
      mode: "dynamic",
      // active: true,
      // offset: { x: 100, y: 200 },
      // style: { textColor: "#000000", fontSize: 18, fontWeight: "bold" },
    }));


  }
}
