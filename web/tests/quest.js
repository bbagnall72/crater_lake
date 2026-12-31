// Makes the simulated headset behave like the real Quest Browser in two ways it otherwise does not:
// 1. A frame rate request is only confirmed while the page is drawing XR frames.
// 2. Pictures go through a projection layer with its own textures, not the older framebuffer layer.
export function likeQuest() {
  const comparePixels = new URLSearchParams(location.search).has('culling-pixels');
  if (comparePixels) {
    // SwiftShader can give thin triangles the wrong depth at MSAA samples. Compare four
    // independently depth-tested pixels for each pixel at the quarter-scale resolution.
    const getAttributes = WebGL2RenderingContext.prototype.getContextAttributes;
    WebGL2RenderingContext.prototype.getContextAttributes = function () {
      return { ...getAttributes.call(this), antialias: false };
    };
  }
  const S = XRSession.prototype, raf = S.requestAnimationFrame, upd = S.updateRenderState; let waiting = [];
  S.updateTargetFrameRate = function (hz) { window.questRequestedRate = hz; return new Promise((ok) => waiting.push(ok)); };
  S.requestAnimationFrame = function (f) { return raf.call(this, (t, fr) => { waiting.forEach((ok) => ok()); waiting = []; f(t, fr); const p = this.__proj; if (p) p.show(); }); };
  S.updateRenderState = function (s) { if (s.layers) { this.__proj = s.layers[0]; return upd.call(this, { baseLayer: s.layers[0].base }); } return upd.call(this, s); };
  window.XRWebGLBinding = class {
    constructor(session, gl) { this.session = session; this.gl = gl; }
    createProjectionLayer(o) {
      window.questScale = o.scaleFactor;
      const gl = this.gl, base = new XRWebGLLayer(this.session, gl, { framebufferScaleFactor: comparePixels ? 0.25 : o.scaleFactor }), w = base.framebufferWidth, h = base.framebufferHeight; const tex = (f) => { const t = gl.createTexture(), old = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); gl.bindTexture(gl.TEXTURE_2D, old); return t; };
      const color = tex(o.colorFormat), depth = tex(o.depthFormat), fb = gl.createFramebuffer(); window.questLayers = (window.questLayers ?? 0) + 1;
      return { base, color, depth, textureWidth: w, textureHeight: h, ignoreDepthValues: false, fixedFoveation: 0, show() { let e; while ((e = gl.getError())) (window.questErrors ??= []).push(e); },
        /** The finished picture for both eyes, as a data URL. The canvas itself stays empty, as it does on the headset. */
        picture() { const r = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), px = new Uint8ClampedArray(w * h * 4), c = document.createElement('canvas'); c.width = w; c.height = h; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r); const x = c.getContext('2d'), im = new ImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(im, 0, 0); return c.toDataURL('image/png'); } };
    }
    getViewSubImage(l, view) { return { colorTexture: l.color, depthStencilTexture: l.depth, viewport: l.base.getViewport(view) }; }
  };
}
