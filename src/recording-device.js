export function environment(gl) {
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    userAgent: navigator.userAgent, logicalCpus: navigator.hardwareConcurrency,
    screen: [screen.width, screen.height], devicePixelRatio,
    embedded: window.top !== window, secure: isSecureContext, isolated: window.crossOriginIsolated,
    webgl: gl.getParameter(gl.VERSION),
    renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    antialias: gl.getContextAttributes()?.antialias, webgpuExposed: !!navigator.gpu,
    sharedArrayBufferExposed: typeof SharedArrayBuffer === 'function'
  }
}
