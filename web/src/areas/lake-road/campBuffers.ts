import { BufferGeometry, Mesh, RawShaderMaterial, Scene, type Camera, type WebGLRenderer } from 'three';

const BYTES_PER_FRAME = 512 * 1024;

type Upload = { buffer: WebGLBuffer; bytes: Uint8Array };

/** Prepares Three's attribute cache for meshes that haven't been presented yet. */
export class CampBuffers {
  private readonly scene = new Scene();
  private readonly scratch = new BufferGeometry();
  private readonly material = new RawShaderMaterial({
    vertexShader: 'attribute vec3 position; void main() { gl_Position = vec4(position, 1.0); }',
    fragmentShader: 'precision mediump float; void main() { gl_FragColor = vec4(0.0); }',
  });
  private readonly mesh = new Mesh(this.scratch, this.material);

  constructor(private renderer: WebGLRenderer, private camera: Camera) {
    this.mesh.frustumCulled = false;
    this.scratch.setDrawRange(0, 0);
    this.scene.add(this.mesh);
    renderer.compile(this.scene, camera);
  }

  *upload(meshes: Iterable<Mesh>) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const seen = new Set<BufferGeometry>();
    for (const mesh of meshes) {
      const { geometry } = mesh;
      if (seen.has(geometry)) continue;
      seen.add(geometry);
      const pending: Upload[] = [];
      // Render a zero-count proxy using the original attribute identities. Three
      // keeps ownership of the GL buffers, including disposal on a context restore.
      this.scratch.attributes = { ...geometry.attributes };
      this.scratch.index = geometry.index;
      const bufferData = gl.bufferData;
      gl.bufferData = function (this: WebGL2RenderingContext, target: number, source: number | AllowSharedBufferSource | null, usage: number) {
        if (!ArrayBuffer.isView(source)) {
          Reflect.apply(bufferData, this, [target, source, usage]);
          return;
        }
        const binding = target === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING;
        const buffer: WebGLBuffer | null = gl.getParameter(binding);
        if (buffer) {
          pending.push({ buffer, bytes: new Uint8Array(source.buffer, source.byteOffset, source.byteLength) });
          Reflect.apply(bufferData, this, [target, source.byteLength, usage]);
        } else Reflect.apply(bufferData, this, [target, source, usage]);
      } as typeof gl.bufferData;
      const { renderer } = this;
      const autoClear = renderer.autoClear;
      const sort = renderer.sortObjects;
      const xr = renderer.xr.enabled;
      try {
        renderer.autoClear = false;
        renderer.sortObjects = false;
        renderer.xr.enabled = false;
        renderer.render(this.scene, this.camera);
      } finally {
        renderer.autoClear = autoClear;
        renderer.sortObjects = sort;
        renderer.xr.enabled = xr;
        gl.bufferData = bufferData;
        this.scratch.attributes = {};
        this.scratch.index = null;
      }
      let remaining = BYTES_PER_FRAME;
      for (const { buffer, bytes } of pending) {
        for (let offset = 0; offset < bytes.length;) {
          if (!remaining) {
            yield 'uploading geometry';
            remaining = BYTES_PER_FRAME;
          }
          const count = Math.min(remaining, bytes.length - offset);
          gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer);
          gl.bufferSubData(gl.COPY_WRITE_BUFFER, offset, bytes, offset, count);
          gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
          remaining -= count;
          offset += count;
        }
      }
      yield 'uploading geometry';
    }
  }

  dispose() {
    this.scratch.dispose();
    this.material.dispose();
  }
}
