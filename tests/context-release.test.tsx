// @vitest-environment jsdom
// A Stage, a SceneView or the <Canvas> engine that unmounts must give its WebGL
// context back. `renderer.dispose()` frees three's GPU resources but leaves the
// context alive until garbage collection, and Chrome keeps at most 16: mounting
// and unmounting more views than that logs "Too many active WebGL contexts" and
// evicts the oldest, which may belong to a view still on screen.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no WebGL. The fake records the order of the calls that matter.
const gl = vi.hoisted(() => ({ calls: [] as string[], live: 0 }));
vi.mock("three", async (importOriginal) => {
  const real = await importOriginal<typeof import("three")>();
  class FakeRenderer {
    domElement: HTMLCanvasElement;
    constructor(opts: { canvas?: HTMLCanvasElement } = {}) {
      this.domElement = opts.canvas ?? document.createElement("canvas");
      gl.live++;
      gl.calls.push("create");
    }
    setPixelRatio() {}
    getPixelRatio() {
      return 1;
    }
    setClearColor() {}
    setSize() {}
    render() {}
    dispose() {
      gl.calls.push("dispose");
    }
    forceContextLoss() {
      gl.live--;
      gl.calls.push("forceContextLoss");
    }
  }
  return { ...real, WebGLRenderer: FakeRenderer };
});

const { Stage, SceneView } = await import("../src/react");
const { threeEngine } = await import("../src/engine");

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  gl.calls = [];
  gl.live = 0;
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  container.remove();
  vi.unstubAllGlobals();
});

describe("WebGL context release", () => {
  it("a Stage releases its context on unmount, after disposing the renderer", () => {
    act(() => root.render(<Stage style={{ width: 320, height: 200 }} />));
    expect(gl.live).toBe(1);
    act(() => root.unmount());
    expect(gl.calls).toEqual(["create", "dispose", "forceContextLoss"]);
    expect(gl.live).toBe(0);
  });

  it("mounting and unmounting 20 views leaves no context alive (Chrome keeps 16)", () => {
    for (let i = 0; i < 20; i++) {
      const r = createRoot(container);
      act(() => r.render(i % 2 ? <Stage /> : <SceneView scene={{ nodes: [], edges: [] }} />));
      act(() => r.unmount());
    }
    expect(gl.live).toBe(0);
    expect(gl.calls.filter((c) => c === "forceContextLoss")).toHaveLength(20);
  });

  it("the <Canvas> engine releases its context on dispose", () => {
    const host = document.createElement("div");
    const handle = threeEngine.mount(host, { x: 0, y: 0, zoom: 1 } as never);
    expect(gl.live).toBe(1);
    handle.dispose();
    expect(gl.calls).toEqual(["create", "dispose", "forceContextLoss"]);
    expect(gl.live).toBe(0);
    expect(host.querySelector("canvas")).toBeNull();
  });
});
