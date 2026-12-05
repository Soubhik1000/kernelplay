import { Entity, MouseButton, ScriptComponent } from "../../../src/index.js";
import { BoxRenderComponent, ColliderComponent } from "../../../src/index.js";
import { PlayerController } from "../scripts/PlayerController.js";
import { Layers, KeyCode, Keyboard, Mouse, Touch, Input } from "../../../src/index.js";

// import { WebGLBoxRender2D } from "../../../src/index.js";
import { TransformComponent } from "../../../src/index.js";
import { Rigidbody2DComponent, RigidbodyComponent } from "../../../src/index.js";

import { Vector2, Vector3, Mathf, Random } from "../../../src/index.js";
import { Timer, Cooldown, UIJoystick } from "../../../src/index.js";

export function TestPlayer(x = 100, y = 100) {
    const player = new Entity("Player", "player");
    player.layer = Layers.Player;
    player.zIndex = -10;
    // player.id = 100;

    // player.addComponent("position", new PositionComponent(x, y));
    player.addComponent("transform", new TransformComponent({
        position: { x, y },
        scale: { x: 1, y: 1 }
    }));

    player.addComponent("rigidbody", new RigidbodyComponent({
        mass: 1,
        gravityScale: 1,
        drag: 1,
        useGravity: false
    }));

    // player.addComponent("velocity", new VelocityComponent());
    player.addComponent("collider", new ColliderComponent());

    player.addComponent("renderer", new BoxRenderComponent({ color: "#FF0000", zIndex: -10 }));
    // player.addComponent("renderer", new WebGLBoxRender2D({color:"#FF0000"}));

    player.addComponent("PlayerScript", new PlayerScript());

    return player;
}

class PlayerScript extends ScriptComponent {
    onStart() {
        this.rb = this.entity.getComponent("rigidbody");
        this.transform = this.entity.getComponent("transform");

        this.fireCooldown = new Cooldown(0.2); // 5 shots/sec
        this.timer = new Timer(3, true);

        // Input.registerAction("go", {
        //     keys: [KeyCode.Z, KeyCode.X],
        //     buttons: [GamepadButton.X, GamepadButton.RB],
        // });
        this.speed = 200;
    }

    start() {
        super.start();

        // console.log(this.game.canvas.canvas);
        // Touch.init(this.game.canvas.canvas);



    }

    update(dt) {

        this.fireCooldown.update(dt);
        this.timer.update(dt);

        Input.TOUCH_SENSITIVITY = 1;

        // if (Keyboard.isPressed(KeyCode.W) || Keyboard.isPressed(KeyCode.ArrowUp)) {
        //     // this.transform.position.y -= this.speed;
        //     this.transform.position.y -= this.speed * dt;
        // }
        // if (Keyboard.isPressed(KeyCode.S) || Keyboard.isPressed(KeyCode.ArrowDown)) {
        //     // this.transform.position.y += this.speed;
        //     this.transform.position.y += this.speed * dt;
        // }
        // if (Keyboard.isPressed(KeyCode.A) || Keyboard.isPressed(KeyCode.ArrowLeft)) {
        //     // this.transform.position.x -= this.speed;
        //     this.transform.position.x -= this.speed * dt;
        // }
        // if (Keyboard.isPressed(KeyCode.D) || Keyboard.isPressed(KeyCode.ArrowRight)) {
        //     // this.transform.position.x += this.speed;
        //     this.transform.position.x += this.speed * dt;
        // }

        // if (Keyboard.isPressed(KeyCode.ArrowRight)) this.rb.addForce(800, 0);
        // if (Keyboard.isPressed(KeyCode.ArrowLeft)) this.rb.addForce(-800, 0);
        // if (Keyboard.isPressed(KeyCode.ArrowDown)) this.rb.addForce(0, 800);
        // if (Keyboard.isPressed(KeyCode.ArrowUp)) this.rb.addForce(0, -800);

        const touch = Touch.getAxis();
        // console.log(touch);
        if (Keyboard.isPressed(KeyCode.ArrowRight) || touch.x > 0.1)  this.rb.addForce(800 * (touch.x > 0.1 ? touch.x : 1), 0);
        if (Keyboard.isPressed(KeyCode.ArrowLeft)  || touch.x < -0.1) this.rb.addForce(-800 * (touch.x < -0.1 ? Math.abs(touch.x) : 1), 0);
        if (Keyboard.isPressed(KeyCode.ArrowDown)  || touch.y > 0.1)  this.rb.addForce(0, 800 * (touch.y > 0.1 ? touch.y : 1));
        if (Keyboard.isPressed(KeyCode.ArrowUp)    || touch.y < -0.1) this.rb.addForce(0, -800 * (touch.y < -0.1 ? Math.abs(touch.y) : 1));

        if (Keyboard.isPressed("q")) this.transform.rotation.z -= 2 * dt;
        if (Keyboard.isPressed("e")) this.transform.rotation.z += 2 * dt;

        // const touch = Touch.getAxis();
        // const TOUCH_SENSITIVITY = 0.5;

        // if (Keyboard.isPressed(KeyCode.ArrowRight)) this.rb.addForce(800, 0);
        // if (Keyboard.isPressed(KeyCode.ArrowLeft)) this.rb.addForce(-800, 0);
        // if (Keyboard.isPressed(KeyCode.ArrowDown)) this.rb.addForce(0, 800);
        // if (Keyboard.isPressed(KeyCode.ArrowUp)) this.rb.addForce(0, -800);

        // if (touch.x > 0.1) this.rb.addForce(800 * touch.x * TOUCH_SENSITIVITY, 0);
        // if (touch.x < -0.1) this.rb.addForce(800 * touch.x * TOUCH_SENSITIVITY, 0);
        // if (touch.y > 0.1) this.rb.addForce(0, 800 * touch.y * TOUCH_SENSITIVITY);
        // if (touch.y < -0.1) this.rb.addForce(0, 800 * touch.y * TOUCH_SENSITIVITY);

        // let force = 20000;
        // if (Touch.swipeRight()) this.rb.addForce(force, 0);
        // if (Touch.swipeLeft())  this.rb.addForce(-force, 0);
        // if (Touch.swipeDown())  this.rb.addForce(0, force);
        // if (Touch.swipeUp())    this.rb.addForce(0, -force);

        // if (Keyboard.wasPressed(KeyCode.N)) {
        //     console.log('k');
        // }


        // const FORCE = 800;
        // const h = Input.getAxis("horizontal");
        // const v = Input.getAxis("vertical");
        // // console.log(h);


        // if (Math.abs(h) > 0.1) this.rb.addForce(FORCE * h, 0);
        // if (Math.abs(v) > 0.1) this.rb.addForce(0, FORCE * v);

        if (Keyboard.isPressed(KeyCode.Shift)) {
            const movement = Vector2.scale(this.rb.velocity, dt);
            const newp = Vector2.add(this.transform.position, movement);
            this.transform.position.x = newp.x;
            this.transform.position.y = newp.y;
        }

        if (Input.isPressed('go')) {
            console.log("done go");
        }

        if (Input.isPressed('jump')) {
            console.log("jump done");
        }

        if (Keyboard.wasPressed('c')) {
            // this.wall.getComponent('position').x = 0;
            // console.log(this.entity.hasTag("player"));

            // console.log(this.hasTag("player"));

            // const wall = this.entity.scene.findByTag("wall");

            // const wall = this.findByTag("wall");
            // wall.getComponent('transform').position.x = 0;

            // const wall = this.entity.scene.findAllByTag("wall");

            // const wall = this.findAllByTag("wall");
            // wall[1].getComponent('transform').position.x = 0;

            // this.enemy.destroy();
            //         if (this.enemy) {
            //             // console.log(this.enemy);
            //   const enemyPos = this.enemy.getComponent("transform").position;
            //   console.log("Enemy at:", enemyPos.x);
            // }

            // this.camera1.setTarget(this.entity);
            // this.camera1.getComponent("camera").setTarget();
            // console.log(this.camera1.getComponent("transform").getPosition());

            // this.camera1.getComponent("transform").position.x = 0;

            // this.game.setTimeScale(0.25);
            // this.entity.scene.game.setTimeScale(0.25);
            console.log(this.game.loop);
            // this.game.setTimeScale(0.25);
            this.game.setTimeScale(0);
            // this.game.setTimeScale(10);

        }

        if (Keyboard.isPressed(KeyCode.Q)) {
            const position = new Vector2(10, 5);
            const velocity = new Vector2(2, 1);

            // const newPosition = Vector2.add(position, velocity);
            // console.log(newPosition);

            // this.transform.setPosition(newPosition.x,newPosition.y);
            // this.transform.setPosition(newPosition);


            // Game Example (enemy chasing player)
            // const dir = Vector2.sub(position, velocity);
            // console.log(dir);
            // this.transform.setPosition(new Vector2(100, 50));

            // Distance (AI / triggers / collision)
            // const a = new Vector2(0, 0);
            // const b = new Vector2(3, 4);

            // const distance = Vector2.distance(a, b);
            // console.log(distance);


            // Normalize (direction vector)
            // const v = new Vector2(10, 0);
            // const n = new Vector2(10,0).normalize();
            // console.log(n);

            // direction vector
            // let s = Vector2.sub(new Vector2(0,0), this.transform.position)
            // const dir = new Vector2(
            //     s.x,
            //     s.y
            // ).normalize();

            // const dir = Vector2.sub(new Vector2(0,0), this.transform.position).normalize();
            // console.log(dir);

            // this.transform.position.x += dir.x * 100 * dt;
            // this.transform.position.y += dir.y * 100 * dt;

            console.log(Vector2.distanceSq(new Vector2(0, 0), this.transform.position));


        }

        // this.transform.position.x = Mathf.clamp(this.transform.position.x, 20, 780)
        // this.transform.position.y = Mathf.clamp(this.transform.position.y, 20, 580)


        // if (Mouse.isPressed(MouseButton.Left)) {
        //     // console.log('j');
        //     // let pos = this.camera.screenToWorld(Mouse.x, Mouse.y);
        //     this.transform.position.x = Mathf.lerp(this.transform.position.x, Mouse.x, 0.05)
        //     this.transform.position.y = Mathf.lerp(this.transform.position.y, Mouse.y, 0.05)
        // }

        if (Keyboard.wasPressed(KeyCode.W)) {
            const x = Random.range(0, 100);
            const n = Random.int(1, 6);
            console.log(x, n);
        }

        if (Keyboard.wasPressed(KeyCode.L)) {
            this.camera.setTarget(this.entity);
        }

        if (Keyboard.isPressed(KeyCode.F)) {
            if (this.fireCooldown.trigger()) {
                this.shoot();
            }
        }

        // if (this.timer.isFinished()) {

        //     this.spawnEnemy();

        //     this.timer.start();
        // }

        // console.log(this.timer.progress);



    }

    shoot() {
        console.log("Bang!");
    }

    spawnEnemy() {
        console.log("Spawn!");
    }
}
