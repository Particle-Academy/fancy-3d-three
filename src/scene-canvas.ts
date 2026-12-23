import type { Object3D, Scene } from "three";

// A three scene does not know the canvas it is drawn on. A registered symbol, not
// a module WeakMap: the package's CommonJS entries each carry their own copy.
const CANVAS = Symbol.for("@particle-academy/fancy-3d-three/canvas");
type Marked = { [CANVAS]?: Element };

/** Remember the canvas a scene is drawn on, so its meshes can read the tokens in scope there. */
export function setSceneCanvas(scene: Scene, canvas: Element): void {
  (scene as Marked)[CANVAS] = canvas;
}

/** The canvas of the scene `object` is in, when this package drew it. */
export function sceneCanvas(object: Object3D | undefined): Element | undefined {
  let root = object;
  while (root?.parent) root = root.parent;
  return (root as Marked | undefined)?.[CANVAS];
}
