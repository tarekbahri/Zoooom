import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acquireSafeWebGLContext,
  isNullWebglContextError,
  releaseWebGLRenderer,
} from './webglSafeInit.ts';

function makeMockCanvas(
  handlers: Record<string, () => unknown>
): HTMLCanvasElement {
  return {
    getContext(id: string) {
      const fn = handlers[id];
      return fn ? fn() : null;
    },
  } as unknown as HTMLCanvasElement;
}

function makeFakeGl(opts?: {
  lost?: boolean;
  renderer?: string;
  missingPrecision?: boolean;
}) {
  return {
    RENDERER: 0x1f01,
    getShaderPrecisionFormat: opts?.missingPrecision ? undefined : () => ({ precision: 23 }),
    isContextLost: () => Boolean(opts?.lost),
    getExtension: (name: string) =>
      name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null,
    getParameter: () => opts?.renderer ?? 'Apple GPU',
  };
}

test('acquireSafeWebGLContext uses webgl2 directly and detects Apple GPU without a probe canvas', () => {
  let calls = 0;
  const canvas = makeMockCanvas({
    webgl2: () => {
      calls += 1;
      return makeFakeGl({ renderer: 'Apple GPU' });
    },
  });
  const res = acquireSafeWebGLContext(canvas);
  assert.ok(res);
  assert.equal(res.isWebGL2, true);
  assert.equal(res.isSoftwareGl, false);
  assert.equal(res.glRenderer, 'Apple GPU');
  assert.equal(calls, 1);
});

test('acquireSafeWebGLContext falls back to webgl1 when webgl2 is null or lost', () => {
  const canvas = makeMockCanvas({
    webgl2: () => makeFakeGl({ lost: true }),
    webgl: () => makeFakeGl({ renderer: 'Apple A15 GPU' }),
  });
  const res = acquireSafeWebGLContext(canvas);
  assert.ok(res);
  assert.equal(res.isWebGL2, false);
  assert.equal(res.glRenderer, 'Apple A15 GPU');
});

test('acquireSafeWebGLContext returns null cleanly when all contexts fail or lack getShaderPrecisionFormat', () => {
  const canvas = makeMockCanvas({
    webgl2: () => null,
    webgl: () => makeFakeGl({ missingPrecision: true }),
    'experimental-webgl': () => {
      throw new Error('blocked');
    },
  });
  assert.equal(acquireSafeWebGLContext(canvas), null);
});

test('releaseWebGLRenderer disposes, forces context loss, and zeroes backing buffer size', () => {
  let disposed = false;
  let lost = false;
  const domElement = { width: 800, height: 600 } as HTMLCanvasElement;
  releaseWebGLRenderer({
    dispose: () => {
      disposed = true;
    },
    forceContextLoss: () => {
      lost = true;
    },
    domElement,
  });
  assert.equal(disposed, true);
  assert.equal(lost, true);
  assert.equal(domElement.width, 0);
  assert.equal(domElement.height, 0);
});

test('isNullWebglContextError recognizes the exact iOS Safari getShaderPrecisionFormat crash', () => {
  assert.equal(
    isNullWebglContextError(
      "null is not an object (evaluating 'e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT)')"
    ),
    true
  );
  assert.equal(isNullWebglContextError('Custom user error'), false);
});
