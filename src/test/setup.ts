import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

if (!window.DOMRect) {
  window.DOMRect = class DOMRect {
    x: number; y: number; width: number; height: number;
    top: number; right: number; bottom: number; left: number;
    constructor(x = 0, y = 0, width = 0, height = 0) {
      this.x = x; this.y = y; this.width = width; this.height = height;
      this.top = y; this.right = x + width; this.bottom = y + height; this.left = x;
    }
    static fromRect({ x = 0, y = 0, width = 0, height = 0 } = {}) {
      return new window.DOMRect(x, y, width, height);
    }
  } as typeof DOMRect;
} else if (!(window.DOMRect as unknown as { fromRect?: typeof DOMRect.fromRect }).fromRect) {
  Object.defineProperty(window.DOMRect, "fromRect", {
    value: ({ x = 0, y = 0, width = 0, height = 0 } = {}) => new window.DOMRect(x, y, width, height),
  });
}
