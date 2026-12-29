const V = new URL('../public/vendor/three/', import.meta.url).href;
export function resolve(spec, ctx, next) {
  if (spec === 'three' || spec === 'three/webgpu') return { url: V + 'three.webgpu.js', shortCircuit: true };
  if (spec === 'three/tsl') return { url: V + 'three.tsl.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: V + 'addons/' + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}
