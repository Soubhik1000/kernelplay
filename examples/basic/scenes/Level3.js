import { Scene, Entity, CameraComponent, TransformComponent, AudioListener } from "../../../src/index.js";
import { Player } from "../prefabs/Player1.js";
import { Wall } from "../prefabs/Wall.js";

export class Level3 extends Scene{
    init(){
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

        const player = Player(200, 100);

        const wall = new Wall(670, 260);
        // wall.getComponent('renderer').color = '#ff0000';
        wall.getComponent("transform").scale.y = 1.5;
        wall.getComponent("transform").scale.x = 20;


        this.addEntity(camera);
        this.addEntity(player);
        this.addEntity(wall);
    }
}