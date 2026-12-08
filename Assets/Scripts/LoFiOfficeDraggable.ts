import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {
  InteractableManipulation,
  RotationAxis
} from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"

/**
 * Makes a unit root grabbable with InteractionKit: translate + optional yaw, no scale.
 * Stays world-anchored where released. Tiny drags (< clickThresholdCm) snap back and count as a click.
 */
@component
export class LoFiOfficeDraggable extends BaseScriptComponent {
  @input
  @hint("Release displacement (cm) below which a grab counts as a click and the object snaps back")
  clickThresholdCm: number = 2

  @input
  @hint("Allow yaw (Y-axis) rotation while grabbing")
  allowRotation: boolean = true

  @input
  @hint("Box collider size (cm) created when the root has no collider")
  colliderSizeCm: vec3 = new vec3(20, 20, 4)

  @input
  @hint("Local offset (cm) of the grab collider; non-zero creates a child DragHandle")
  colliderCenterCm: vec3 = new vec3(0, 0, 0)

  private readonly dragStartEvent: Event<void> = new Event<void>()
  private readonly dragEndEvent: Event<void> = new Event<void>()
  private readonly clickEvent: Event<void> = new Event<void>()

  readonly onDragStart: PublicApi<void> = this.dragStartEvent.publicApi()
  readonly onDragEnd: PublicApi<void> = this.dragEndEvent.publicApi()
  readonly onClick: PublicApi<void> = this.clickEvent.publicApi()

  private dragging: boolean = false
  private releaseHandled: boolean = false
  private startPos: vec3 = vec3.zero()
  private startRot: quat = quat.quatIdentity()

  private interactable: Interactable | null = null
  private manipulation: InteractableManipulation | null = null
  private usesChildHandle: boolean = false

  isDragging(): boolean {
    return this.dragging
  }

  onAwake(): void {
    const root = this.getSceneObject()
    let holder: SceneObject = root

    const existingCollider = root.getComponent("Physics.ColliderComponent") as ColliderComponent
    const center = this.colliderCenterCm
    const hasOffset = center.x !== 0 || center.y !== 0 || center.z !== 0

    if (isNull(existingCollider)) {
      if (hasOffset) {
        holder = global.scene.createSceneObject("DragHandle")
        holder.setParent(root)
        holder.getTransform().setLocalPosition(center)
        this.usesChildHandle = true
      }
      const collider = holder.createComponent("Physics.ColliderComponent") as ColliderComponent
      const box = Shape.createBoxShape()
      box.size = this.colliderSizeCm
      collider.shape = box
      collider.debugDrawEnabled = false
    }

    const existingInteractable = holder.getComponent(Interactable.getTypeName()) as Interactable
    this.interactable = !isNull(existingInteractable)
      ? existingInteractable
      : (holder.createComponent(Interactable.getTypeName()) as Interactable)

    const existingManip = root.getComponent(InteractableManipulation.getTypeName()) as InteractableManipulation
    this.manipulation = !isNull(existingManip)
      ? existingManip
      : (root.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation)

    // IK init-order rule: all configuration + subscriptions happen in OnStart.
    this.createEvent("OnStartEvent").bind(() => this.onStart())
  }

  private onStart(): void {
    const manip = this.manipulation
    const interactable = this.interactable
    if (!manip || !interactable) {
      print("LoFiOfficeDraggable: missing IK components on " + this.getSceneObject().name)
      return
    }

    if (this.usesChildHandle) {
      manip.setNewInteractable(interactable)
    }
    manip.setManipulateRoot(this.getTransform())
    manip.setCanScale(false)
    manip.setCanTranslate(true)
    manip.setCanRotate(this.allowRotation)
    if (this.allowRotation) {
      manip.rotationAxis = RotationAxis.Y
    }

    manip.onManipulationStart.add(() => this.handleManipulationStart())
    manip.onManipulationEnd.add(() => this.handleManipulationEnd())

    interactable.onTriggerStart.add(() => {
      this.releaseHandled = false
    })
    interactable.onTriggerEnd.add(() => this.handleTriggerEnd())
  }

  private handleManipulationStart(): void {
    const t = this.getTransform()
    this.startPos = t.getWorldPosition()
    this.startRot = t.getWorldRotation()
    this.releaseHandled = false
    this.dragging = true
    this.dragStartEvent.invoke()
  }

  private handleManipulationEnd(): void {
    if (!this.dragging) {
      return
    }
    this.dragging = false
    this.releaseHandled = true
    const t = this.getTransform()
    const displacement = t.getWorldPosition().distance(this.startPos)
    if (displacement < this.clickThresholdCm) {
      t.setWorldPosition(this.startPos)
      t.setWorldRotation(this.startRot)
      this.clickEvent.invoke()
    } else {
      this.dragEndEvent.invoke()
    }
  }

  private handleTriggerEnd(): void {
    if (this.dragging) {
      // Manipulation end will resolve this release.
      return
    }
    if (this.releaseHandled) {
      this.releaseHandled = false
      return
    }
    this.clickEvent.invoke()
  }
}
