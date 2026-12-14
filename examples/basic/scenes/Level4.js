import { Scene, Entity, CameraComponent, TransformComponent, AudioListener, ScriptComponent } from "../../../src/index.js";
import { Player } from "../prefabs/Player1.js";
import { Wall } from "../prefabs/Wall.js";
import { BoxRenderComponent, ShapeRenderer, ColliderComponent, RigidbodyComponent } from "../../../src/index.js";
import { KeyCode, Keyboard, Touch } from "../../../src/index.js";

import { RigidbodyPlusComponent } from "../../../src/core/physics/RigidbodyPlusComponent.js";
import { ColliderPlusComponent } from "../../../src/core/components/ColliderPlusComponent.js";
import { ShapeColliderComponent } from "../../../src/core/components/ShapeColliderComponent.js";

export class Level4 extends Scene {
    init() {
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

        // const player = Player(200, 100);

        const player = new Entity("Ball");
        player.addComponent("transform", new TransformComponent({
            position: { x: 100, y: 100, z: 0 },
            scale: { x: 1, y: 1, z: 1 }
        }));
        player.addComponent("renderer", new BoxRenderComponent({ color: "#ff0000" }));
        // player.addComponent("collider", new ColliderPlusComponent({
        //     friction: 0.4,
        //     bounciness: 0,
        // }));

        player.addComponent("collider", new ShapeColliderComponent({
            type: "circle",
            // height: 60,
            friction: 0.4,
            bounciness: 0,
        }));

        player.addComponent("rigidbody", new RigidbodyPlusComponent({
            mass: 1,
            // gravityScale: 1,
            // isKinematic: false,  // kinematic = not affected by gravity/forces
            drag: 1,
            useGravity: false,
            // freezeRotation: true,
            // collisionDetection: "discrete",
            collisionDetection: "continuous",
            // centerOfMass: { x: 100, y: 0 },
        }));
        player.addComponent("script", new PlayerScript());

        const OB = new Entity("OB");
        OB.addComponent("transform", new TransformComponent({
            position: { x: 300, y: 300, z: 0 },
            scale: { x: 1, y: 1, z: 1 }
        }));
        OB.addComponent("renderer", new BoxRenderComponent({ color: "#000000" }));
        OB.addComponent("collider", new ColliderPlusComponent());
        OB.addComponent("rigidbody", new RigidbodyPlusComponent({
            mass: 1,
            // gravityScale: 1,
            // isKinematic: false,  // kinematic = not affected by gravity/forces
            drag: 1,
            useGravity: false
        }));

        // wall.addComponent("renderer", new ShapeRenderer({
        //     shape: "circle",
        //     radius: 32,
        //     color: "#2244aa",
        //     filled: true,
        //     strokeColor: 0xffffff,
        //     strokeWidth: 2,
        // }));

        // ball.addComponent("collider", new ColliderComponent({ isTrigger: true }));
        // ball.setParent(player, false);

        const platforme = new Entity("platforme");
        platforme.addComponent("transform", new TransformComponent({
            position: { x: 300, y: 400, z: 0 },
            scale: { x: 10, y: 1, z: 1 }
        }));
        platforme.addComponent("renderer", new BoxRenderComponent({ color: "#000000" }));
        platforme.addComponent("collider", new ColliderPlusComponent());


        this.addEntity(camera);
        this.addEntity(player);
        this.addEntity(OB);
        this.addEntity(platforme);
    }
}

class PlayerScript extends ScriptComponent {
    onStart(){
        this.rb = this.entity.getComponent("rigidbody");
        this.transform = this.entity.getComponent("transform");
    }

    update(dt){
        
        if (Keyboard.isPressed(KeyCode.ArrowRight)) this.rb.addForce(800, 0);
        if (Keyboard.isPressed(KeyCode.ArrowLeft)) this.rb.addForce(-800, 0);
        if (Keyboard.isPressed(KeyCode.ArrowDown)) this.rb.addForce(0, 800);
        if (Keyboard.isPressed(KeyCode.ArrowUp)) this.rb.addForce(0, -800);

        // if (Keyboard.isPressed("q")) this.transform.rotation.z -= 2 * dt;
        // if (Keyboard.isPressed("e")) this.transform.rotation.z += 2 * dt;

        if (Keyboard.isPressed("q")) this.rb.addTorque(-800);
        if (Keyboard.isPressed("e")) this.rb.addTorque(800);

    }
}