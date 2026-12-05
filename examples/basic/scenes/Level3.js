import { Scene, Entity, CameraComponent, TransformComponent, AudioListener } from "../../../src/index.js";
import { Player } from "../prefabs/Player1.js";
import { Wall } from "../prefabs/Wall.js";
import { BoxRenderComponent, ShapeRenderer, ColliderComponent, RigidbodyComponent } from "../../../src/index.js";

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

        const gun = new Entity("Gun");
        gun.addComponent("transform", new TransformComponent({
            position: {x: 27, y: 5, z: 0},
            scale: {x: 0.6, y: 0.2, z: 1}
        }));
        gun.addComponent("renderer", new BoxRenderComponent({color:"#ff0000"}));
        // gun.addComponent("rigidbody", new RigidbodyComponent({
        //     mass: 1,
        //     gravityScale: 1,
        //     drag: 1,
        //     // useGravity: false
        //   }));
        // gun.addComponent("collider", new ColliderComponent());
        gun.setParent(player, false);

        const muzzle = new Entity("Muzzle");
        muzzle.addComponent("transform", new TransformComponent({
            position: {x: 40, y: 0, z: 0},
            scale: {x: 0.2, y: 0.2, z: 1}
        }));
        muzzle.addComponent("renderer", new BoxRenderComponent({color:"#000000"}));
        muzzle.setParent(player, false);

        const wall = new Wall(670, 260);
        // wall.getComponent('renderer').color = '#ff0000';
        wall.getComponent("transform").scale.y = 1.5;
        wall.getComponent("transform").scale.x = 20;


        this.addEntity(camera);
        this.addEntity(player);
        this.addEntity(wall);
        this.addEntity(gun);
    }
}