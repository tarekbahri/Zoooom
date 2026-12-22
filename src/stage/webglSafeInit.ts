export interface SafeWebGLAcquisition {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
  isWebGL2: boolean;
  glRenderer: string;
  isSoftwareGl: boolean;
}

const SOFTWARE_GL_RE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

function isUsableContext(
  gl: RenderingContext | null | undefined
): gl is WebGLRenderingContext | WebGL2RenderingContext {
  if (!gl) return false;
  const candidate = gl as WebGLRenderingContext | WebGL2RenderingContext;
  if (typeof candidate.getShaderPrecisionFormat !== 'function') return false;
  if (typeof candidate.isContextLost === 'function' && candidate.isContextLost()) return false;
  return true;
}

/**
 * Acquires a live WebGL2 (or WebGL1 fallback) context directly on the target
 * canvas and inspects the renderer string on that exact context.
 *
 * Avoids creating and immediately losing a throwaway probe canvas, which can
 * trigger `null is not an object (evaluating 'e.getShaderPrecisionFormat(...)')`
 * on iOS Safari under tight WebGL context / GPU memory limits.
 */
export function acquireSafeWebGLContext(
  canvas: HTMLCanvasElement,
  attrs: WebGLContextAttributes = {}
): SafeWebGLAcquisition | null {
  const attempts: Array<{ id: 'webgl2' | 'webgl' | 'experimental-webgl'; attrs?: WebGLContextAttributes }> = [
    { id: 'webgl2', attrs },
    { id: 'webgl2', attrs: { antialias: false } },
    { id: 'webgl', attrs },
    { id: 'webgl', attrs: { antialias: false } },
    { id: 'experimental-webgl' },
  ];

  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  let isWebGL2 = false;

  for (const attempt of attempts) {
    try {
      const ctx = attempt.attrs
        ? canvas.getContext(attempt.id, attempt.attrs)
        : canvas.getContext(attempt.id);
      if (isUsableContext(ctx)) {
        gl = ctx;
        isWebGL2 = attempt.id === 'webgl2';
        break;
      }
    } catch {
      // Try next fallback context id/attributes
    }
  }

  if (!gl) return null;

  let glRenderer = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    glRenderer = String(gl.getParameter(param) || '');
  } catch {
    glRenderer = '';
  }

  return {
    canvas,
    gl,
    isWebGL2,
    glRenderer: glRenderer || (isWebGL2 ? 'webgl2' : 'webgl1'),
    isSoftwareGl: SOFTWARE_GL_RE.test(glRenderer),
  };
}

/**
 * Releases a Three.js WebGLRenderer AND explicitly returns its WebGL context
 * slot + backing buffer to WebKit/iOS Safari immediately instead of waiting for GC.
 */
export function releaseWebGLRenderer(
  renderer:
    | {
        dispose: () => void;
        forceContextLoss?: () => void;
        domElement?: HTMLCanvasElement | null;
      }
    | null
    | undefined
): void {
  if (!renderer) return;
  try {
    renderer.dispose();
  } catch {
    // Ignore disposal errors
  }
  try {
    renderer.forceContextLoss?.();
  } catch {
    // Ignore context loss errors if already lost
  }
  try {
    const el = renderer.domElement;
    if (el) {
      el.width = 0;
      el.height = 0;
    }
  } catch {
    // Ignore sizing errors
  }
}

export function isNullWebglContextError(message: string): boolean {
  return /getShaderPrecisionFormat|null is not an object|Cannot read properties of null|WebGL context could not be created/i.test(
    message
  );
}
