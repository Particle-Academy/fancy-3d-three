// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Color, Mesh, MeshStandardMaterial, Object3D } from "three";
import { SCENE_PALETTES } from "@particle-academy/fancy-3d";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no WebGL: keep the colour the renderer clears to.
const cleared: Color[] = [];
vi.mock("three", async (importOriginal) => {
  const real = await importOriginal<typeof import("three")>();
  class FakeRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio() {}
    getPixelRatio() { return 1; }
    setClearColor(c: Color) { cleared.push(c); }
    setSize() {}
    render() {}
    dispose() {}
    forceContextLoss() {}
  }
  return { ...real, WebGLRenderer: FakeRenderer };
});

// The elements the core palette was read at, and a stand-in for a core that resolves tokens.
const palettes: unknown[] = [];
const themed: { canvas?: string } = {};
vi.mock("@particle-academy/fancy-3d", async (importOriginal) => {
  const real = await importOriginal<typeof import("@particle-academy/fancy-3d")>();
  return {
    ...real,
    scenePalette: (theme?: "light" | "dark" | "auto", el?: Element | null) => {
      if (el) palettes.push(el);
      return { ...real.scenePalette(theme, el), ...(themed.canvas ? { canvas: themed.canvas } : {}) };
    },
  };
});

const { Group } = await import("three");
const { Stage, Monitor, SceneView, useStage } = await import("../src/react");
const { createBuilding, createMonitor, createSign } = await import("../src/primitives");
const { threeEngine } = await import("../src/engine");

let stage: ReturnType<typeof useStage>;
function Probe() {
  stage = useStage();
  return null;
}
const materialOf = (o: Object3D) => [(o as Mesh).material].flat()[0] as MeshStandardMaterial;
const hex = (o: Object3D) => `#${materialOf(o).color.getHexString()}`;
const stageColor = () => `#${cleared.at(-1)!.getHexString()}`;

const AT: [number, number, number] = [0, 0, 0];
function paint(own: Partial<typeof DEFAULTS> = {}): typeof DEFAULTS {
  act(() =>
    root.render(
      <Stage clearColor={own.stage}>
        <Monitor name="m" position={AT} width={2} height={1} bezel={own.bezel} background={own.pane} />
        <Probe />
      </Stage>,
    ),
  );
  const { scene } = stage;
  const pane = scene.children.find((o) => o.userData.screenName === "m")!;
  const bezel = scene.children.find((o) => (o as Mesh).geometry?.type === "BoxGeometry")!;
  const screen = { type: "color", color: "#ffffff" } as const;
  // Drawn in a group, as a host that arranges its meshes would.
  const group = new Group();
  scene.add(group);
  return {
    stage: stageColor(),
    pane: hex(pane),
    bezel: hex(bezel),
    body: hex(createMonitor({ scene: group, width: 2, height: 1, bezel: own.body, screen }).body),
    post: hex(createSign({ scene: group, width: 2, height: 1, postColor: own.post, surface: screen }).post),
    building: hex(createBuilding({ scene: group, width: 1, height: 1, depth: 1, surface: own.building ? { type: "color", color: own.building } : undefined })),
  };
}

/** Every default this package paints, before any token. */
const DEFAULTS = { stage: "#06080f", pane: "#0b1220", bezel: "#0b0f17", body: "#0b0f17", post: "#1f2937", building: "#475569" };

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  // jsdom has no 2D canvas; saying so here keeps its "not implemented" notice out.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null as never);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.documentElement.removeAttribute("style");
  palettes.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const setTokens = (el: HTMLElement, tokens: Record<string, string>) =>
  Object.entries(tokens).forEach(([name, value]) => el.style.setProperty(name, value));

describe("default colours", () => {
  it("are the ones they always were when no token is set", () => {
    expect(paint()).toEqual(DEFAULTS);
    expect(container.querySelector<HTMLElement>("[data-fancy-3d-screen]")!.style.background).toMatch(/#0b1220|rgb\(11, 18, 32\)/);
  });

  it("follow the kit's tokens, read where the Stage is", () => {
    setTokens(container, {
      "--fancy-surface-dark": "#111111",
      "--fancy-p-neutral-950": "#222222",
      "--fancy-p-neutral-800": "#333333",
      "--fancy-p-neutral-600": "#444444",
    });
    expect(paint()).toEqual({ stage: "#111111", pane: "#111111", bezel: "#222222", body: "#222222", post: "#333333", building: "#444444" });
  });

  it("prefer this package's own token over the kit's", () => {
    setTokens(container, {
      "--fancy-surface-dark": "#111111",
      "--fancy-p-neutral-950": "#222222",
      "--fancy-3d-stage-bg": "#a00000",
      "--fancy-3d-monitor-bg": "#b00000",
      "--fancy-3d-monitor-bezel": "#c00000",
      "--fancy-3d-sign-post": "#d00000",
      "--fancy-3d-building": "#e00000",
    });
    expect(paint()).toEqual({ stage: "#a00000", pane: "#b00000", bezel: "#c00000", body: "#c00000", post: "#d00000", building: "#e00000" });
    expect(container.querySelector<HTMLElement>("[data-fancy-3d-screen]")!.style.background).toBe(
      "var(--fancy-3d-monitor-bg, var(--fancy-surface-dark, #0b1220))",
    );
  });

  it("lose to an explicit prop", () => {
    setTokens(document.documentElement, {
      "--fancy-3d-stage-bg": "#a00000",
      "--fancy-3d-monitor-bg": "#b00000",
      "--fancy-3d-monitor-bezel": "#c00000",
      "--fancy-3d-sign-post": "#d00000",
      "--fancy-3d-building": "#e00000",
    });
    expect(paint({ stage: "#010101", pane: "#020202", bezel: "#030303", body: "#040404", post: "#050505", building: "#060606" })).toEqual({
      stage: "#010101", pane: "#020202", bezel: "#030303", body: "#040404", post: "#050505", building: "#060606",
    });
  });

  it("take any hex form, and skip a token the browser cannot read", () => {
    setTokens(container, { "--fancy-3d-stage-bg": "#abc", "--fancy-3d-building": "#11223380", "--fancy-3d-sign-post": "not-a-colour" });
    expect(paint()).toMatchObject({ stage: "#aabbcc", building: "#112233", post: DEFAULTS.post });
  });

  it("take a colour that is not hex, through a canvas", () => {
    let style = "";
    const ctx = {
      get fillStyle() { return style; },
      set fillStyle(v: string) { style = v; },
      fillRect() {},
      getImageData: () => ({ data: style.startsWith("oklch") ? [16, 32, 48, 255] : [0, 0, 0, 0] }),
    };
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(ctx as never);
    setTokens(container, { "--fancy-3d-stage-bg": "oklch(0.2 0.1 200)", "--fancy-3d-building": "transparent" });
    expect(paint()).toMatchObject({ stage: "#102030", building: DEFAULTS.building });
  });
});

describe("<SceneView>", () => {
  it("takes its surface from the core palette, resolved where the view is", () => {
    act(() => root.render(<SceneView scene={{ nodes: [], edges: [] }} theme="light"><Probe /></SceneView>));
    expect(stageColor()).toBe(SCENE_PALETTES.light.canvas);
    expect(palettes.at(-1)).toBe(container.querySelector("canvas"));

    // A core that reads the kit's tokens hands back the host's colour, in any hex form.
    themed.canvas = "#abc";
    act(() => root.render(<SceneView scene={{ nodes: [], edges: [] }} theme="dark"><Probe /></SceneView>));
    themed.canvas = undefined;
    expect(stageColor()).toBe("#aabbcc");
  });
});

describe("a mesh with no Stage", () => {
  it("reads the tokens at the document root", () => {
    expect(hex(createBuilding({ width: 1, height: 1, depth: 1 }))).toBe("#475569");
    setTokens(document.documentElement, { "--fancy-3d-building": "#e00000" });
    expect(hex(createBuilding({ width: 1, height: 1, depth: 1 }))).toBe("#e00000");
  });

  it("reads them at the <Canvas> when the canvas engine drew the scene", () => {
    setTokens(container, { "--fancy-3d-building": "#e00000" });
    const handle = threeEngine.mount(container, { x: 0, y: 0, zoom: 1 } as never);
    expect(hex(createBuilding({ scene: handle.root as Object3D, width: 1, height: 1, depth: 1 }))).toBe("#e00000");
    handle.dispose();
  });
});
