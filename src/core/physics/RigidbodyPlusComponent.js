import { Component } from "../Component.js";

/**
 * RigidbodyPlusComponent — RigidbodyComponent + rotation + collision detection mode.
 *
 * Register it under the SAME key you use today ("rigidbody").
 *
 *   angularVelocity   rad/s   (positive = clockwise on screen)
 *   angularDrag       like drag, but for rotation
 *   torque            pending torque, cleared by the engine every step
 *   inertia           null = computed from the collider box and mass; number = your own value
 *   freezeRotation    true = never rotates (use it for a platformer player)
 *   centerOfMass      offset from the collider centre in WORLD units (Physics2DOBB only)
 *   collisionDetection "discrete" | "continuous"
 */
export class RigidbodyPlusComponent extends Component {
  constructor({
    mass = 1,
    gravityScale = 1,
    isKinematic = false,
    drag = 0.05,
    useGravity = true,
    ignoreTimeScale = false,
    timeScale = null,

    angularDrag = 0.05,
    inertia = null,
    freezeRotation = false,
    centerOfMass = { x: 0, y: 0 },
    collisionDetection = "discrete",
  } = {}) {
    super();
    this.mass = mass;
    this.gravityScale = gravityScale;
    this.isKinematic = isKinematic;
    this.drag = drag;
    this.useGravity = useGravity;
    this.ignoreTimeScale = ignoreTimeScale;
    this.timeScale = timeScale;

    this.angularDrag = angularDrag;
    this.inertia = inertia;
    this.freezeRotation = freezeRotation;
    this.centerOfMass = { x: centerOfMass.x ?? 0, y: centerOfMass.y ?? 0 };
    this.collisionDetection = collisionDetection;

    // Pure data — the physics engine writes to these
    this.velocity = { x: 0, y: 0, z: 0 };
    this.force = { x: 0, y: 0, z: 0 };
    this.angularVelocity = 0;
    this.torque = 0;
    this.isGrounded = false;
  }

  get physics() {
    return this.entity?.scene?.game?.physics;
  }

  /**
   * addForce(x, y)                       force
   * addForce(x, y, "impulse")            impulse
   * addForce(x, y, 0, "impulse")         impulse   (old signature still works)
   */
  addForce(x, y, z = 0, mode = "force") {
    if (typeof z === "string") { mode = z; z = 0; }
    this.physics?.addForce(this, x, y, mode);
  }

  addImpulse(x, y) {
    this.addForce(x, y, "impulse");
  }

  /** Rotational push. mode "force" (default, per second) or "impulse" (instant). */
  addTorque(amount, mode = "force") {
    this.physics?.addTorque(this, amount, mode);
  }

  /** Push at a WORLD point — off-centre pushes spin the body. */
  addForceAtPosition(fx, fy, worldX, worldY, mode = "force") {
    this.physics?.addForceAtPosition(this, fx, fy, worldX, worldY, mode);
  }

  setIgnoreTimeScale(ignore) {
    this.ignoreTimeScale = Boolean(ignore);
  }

  setTimeScale(scale) {
    this.timeScale = scale === null ? null : Math.max(0, scale);
  }
}