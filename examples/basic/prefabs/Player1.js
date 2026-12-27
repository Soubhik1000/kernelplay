import { Entity, KeyCode, Keyboard } from "../../../src/index.js";
import { BoxRenderComponent, ColliderComponent, ScriptComponent } from "../../../src/index.js";
// import { PlayerController } from "../scripts/PlayerController.js";
import { Layers } from "../../../src/index.js";
import { ref, uiRef } from "../../../src/index.js";

// import { WebGLBoxRender2D } from "../../../src/index.js";
import { TransformComponent } from "../../../src/index.js";
import { Rigidbody2DComponent, RigidbodyComponent } from "../../../src/index.js";

import { SpriteComponent } from "../../../src/index.js";
import { AnimatorComponent, AnimationClip, AnimatorController } from "../../../src/index.js";
import { AudioSource, Mouse, MouseButton } from "../../../src/index.js";
import { Bullet } from "./Bullet.js";


const idleClip = new AnimationClip({
  name: "idle",
  frames: [0, 2],
  frameRate: 2,
  loop: true,
  gridWidth: 4,
  frameWidth: 64,
  frameHeight: 64,
});

const walkClip = new AnimationClip({
  name: "walk",
  frames: [8, 9, 10, 11],
  frameRate: 6,
  loop: true,
  gridWidth: 4,
  frameWidth: 64,
  frameHeight: 64,
});

const jumpClip = new AnimationClip({
  name: "jump",
  frames: [9],
  frameRate: 1,
  loop: false,   // plays once
  // length: 0.5, 
  gridWidth: 4,
  frameWidth: 64,
  frameHeight: 64,
});

function playerAnimationController() {
  const controller = new AnimatorController()
    .addParameter("speed", "float", 0)
    .addParameter("isGrounded", "bool", false)  // ← add this
    .addParameter("jump", "trigger")

    .addState("idle", idleClip)
    .addState("walk", walkClip)
    .addState("jump", jumpClip)

    // idle → walk: must be moving AND grounded
    .addTransition("idle", "walk", {
      conditions: [
        { param: "speed", op: ">", value: 0.1 },
        { param: "isGrounded", op: "true" },   // ← grounded check
      ],
      hasExitTime: false,
      duration: 0,
    })

    // walk → idle: stopped OR not grounded
    .addTransition("walk", "idle", {
      conditions: [
        { param: "speed", op: "<=", value: 0.1 },
      ],
      hasExitTime: false,
      duration: 0,
    })

    // walk → jump if leaves ground (e.g. walks off a ledge)
    .addTransition("walk", "jump", {
      conditions: [
        { param: "isGrounded", op: "false" },  // ← fell off ledge
      ],
      hasExitTime: false,
      duration: 0,
    })

    // AnyState → jump on trigger
    .addAnyStateTransition("jump", {
      conditions: [{ param: "jump", op: "trigger" }],
      hasExitTime: false,
      priority: 10,
    })

    // jump → idle only when grounded again
    .addTransition("jump", "idle", {
      conditions: [
        { param: "isGrounded", op: "true" },   // ← wait for landing
      ],
      hasExitTime: false,
      duration: 0,
    });

  return controller;
}



export function Player(x = 100, y = 100) {
  const player = new Entity("Player", "player");
  player.layer = Layers.Player;
  player.zIndex = -10;

  player.addComponent("transform", new TransformComponent({
    position: { x, y },
    scale: { x: 1.4, y: 1.4 }
  }));

  player.addComponent("rigidbody", new RigidbodyComponent({
    mass: 1,
    gravityScale: 1,
    drag: 1,
    // useGravity: false
  }));

  // player.addComponent("velocity", new VelocityComponent());
  player.addComponent("collider", new ColliderComponent({ width: 20, height: 45 }));

  player.addComponent("renderer", new SpriteComponent({
    image: "./assets/player_sheet.png",
    sourceWidth: 64,
    sourceHeight: 64,
    width: 50,
    height: 50,
    anchor: { x: 0.5, y: 0.5 },
    zIndex: 10,
    // alpha: 1
  }));

  player.addComponent("animator", new AnimatorComponent({ controller: playerAnimationController() }));

  player.addComponent("playerController", new PlayerController({
    enemy: ref(5),
    force: 400,
    speed: 100,
    camera1: ref(100),
    camera2: ref(101),
    enemypos: ref(5).getComponent("transform"),
    // leftBtn: uiRef(100),
    // rightBtn: uiRef(101),
    inputHandler: ref(150),
  }));

  player.addComponent("audio", new AudioSource({
    // clip: "./assets/jump.mp3",
    clips: {
      run: './assets/run.mp3',
      jump: './assets/jump.mp3',
    },
    volume: 0.15
  }));

  return player;
}

class PlayerController extends ScriptComponent {
  onStart() {
    console.log('onStart player');
    this.isGround = false;
    this.primarycamera = this.entity.scene.getPrimaryCamera();

    this.animator = this.entity.getComponent("animator");
    this.sprite = this.entity.getComponent("renderer");
    this.audio = this.entity.getComponent("audio");

    this._isRunningSoundPlaying = false;
    this._isJumping = false;

    // Animation callbacks
    this.animator.onAnimationEnd = (animName) => {
      if (animName === "attack") {
        this.animator.play("idle");
        // this.audio.stopAll();
        // this._runHandle?.stop();
        // this._runHandle = null;
        // this._isRunningSoundPlaying = false;
      }
      if (animName === "jump") {
        this.animator.play("idle");
        // this.audio.stopAll();
        // this._runHandle?.stop();
        // this._runHandle = null;
        // this._isRunningSoundPlaying = false;
      }
    };
  }

  update(dt) {
    // if (!(dt > 0)) return;
    // if (dt <= 0) return;
    const rb = this.entity.getComponent("rigidbody");
    const transform = this.entity.getComponent("transform");

    rb.velocity.x = 0;
    // rb.velocity.y = 0;

    const touch = this.inputHandler?.getComponent('Script')?.input;

    // if (Keyboard.isPressed(KeyCode.ArrowRight)) rb.addForce(800, 0);
    if (Keyboard.isPressed(KeyCode.ArrowRight) || this._moveRight || touch?.moveRight) {
      // rb.addForce(this.force, 0);
      rb.velocity.x = this.speed;
      // this.sprite.flipX = false;
      transform.scale.x = 1.4;
      // console.log(this.UI_EventHandeler);
      // console.log(this.UI_EventHandeler.getComponent('Script'));

    }
    if (Keyboard.isPressed(KeyCode.ArrowLeft) || this._moveLeft || touch?.moveLeft) {
      // rb.addForce(-this.force, 0);
      rb.velocity.x = -this.speed;
      transform.scale.x = -1.4;
      // transform.scale.y = -1.4;
      // this.sprite.flipX = true;
    }

    // Drive animator — speed parameter only
    const isMoving = rb.velocity.x !== 0;
    this.animator.setParameter("speed", isMoving ? 1 : 0);
    this.animator.setParameter("isGrounded", rb.isGrounded);  // ← this line

    if (Keyboard.isPressed(KeyCode.W)) rb.addForce(0, -30, "impulse");

    if (transform.position.y > 1000) {
      transform.setPosition(100, 100);
    }

    if (Keyboard.isPressed("q")) transform.rotation.z -= 2 * dt;
    if (Keyboard.isPressed("e")) transform.rotation.z += 2 * dt;

    if (rb.isGrounded) {
      if (this._isJumping) this._isJumping = false;
      if (Keyboard.isPressed(KeyCode.Space)) {
        rb.addForce(0, -600, "impulse");
        this.isGround = false;
        // this.animator.play("jump");
        this.animator.setTrigger("jump");

        this.audio.playOneShot('./assets/jump.mp3', {
          volume: 0.1,
        });
        this._isJumping = true;
      }
    }

    if (isMoving && rb.isGrounded) {
      this.audio.playLoop('run', { volume: 0.5 });
    } else {
      this.audio.stopLoop('run');
    }

    if (Mouse.wasPressed(MouseButton.Left)) {
      // Convert mouse to world coordinates
      const worldPos = this.primarycamera.screenToWorld(Mouse.x, Mouse.y);
      // console.log("Mouse in world:", worldPos, "Mouse:", Mouse.x, Mouse.y);

      // const hit = this.entity.scene.raycast(Mouse.x, Mouse.y);

      // const hit = this.raycast(Mouse.x, Mouse.y);
      const hit = this.raycast(worldPos.x, worldPos.y);

      // const hit = this.entity.scene.pick(Mouse.x, Mouse.y);

      // const hit = this.pick(Mouse.x, Mouse.y);
      console.log(hit);

      if (hit) {
        // console.log("Clicked:", hit.entity.name);
        console.log("Clicked:", hit.entity);
        // console.log("Clicked:", hit.name, hit.tag);
      }

      // const mask = Layers.Player | Layers.Ground;

      // const hit = this.entity.scene.raycast(Mouse.x, Mouse.y, {
      //     layerMask: Layers.Player
      // });

      // const hit = this.entity.scene.raycast(Mouse.x, Mouse.y, {
      //     layerMask: mask
      // });

      // console.log("Hit (Player layer only):", hit?.entity?.name);
    }

    if (Keyboard.wasPressed(KeyCode.M)) {
      // this.entity.scene.spawn(Bullet, transform.position.x+10, transform.position.y);
      const muzzle = this.entity.findChild("Muzzle");
      // const muzzlePosition = muzzle.getComponent("transform");
      const muzzlePosition = muzzle.getComponent("transform").getWorldPosition();
      // console.log(muzzlePosition);
      
      // this.instantiate(Bullet, transform.position.x, transform.position.y, true);
      // this.instantiate(Bullet, muzzlePosition.position.x, muzzlePosition.position.y, true);
      // this.instantiate(Bullet, muzzlePosition.worldPosition.x, muzzlePosition.worldPosition.y, true);
      this.instantiate(Bullet, muzzlePosition.x, muzzlePosition.y, true);
    }

    if (Keyboard.wasPressed(KeyCode.L)) {
      // let entity = this.entity.findChild("Gun",true);
      let entity = this.entity.findChild("Muzzle");
      const everything = this.entity.getDescendants();
      console.log(entity);
      console.log(everything);
    }

    if (Keyboard.wasPressed(KeyCode.P)) {
      // console.log(this.entity.removeChild(this.entity.findChild("Gun")));
      console.log(this.entity.removeChild(this.entity.findChild("Wall")));
      // console.log(this.entity.detachChildren());
    }

    if (Keyboard.wasPressed(KeyCode.X)) {
      this.entity.destroy();
    }

  }

  onTriggerEnter(other){

    // console.log(Keyboard.isPressed(KeyCode.O));
    if(Keyboard.isPressed(KeyCode.O)){
      this.entity.addChild(other, true);
      console.log("done");
    }

  }
}
