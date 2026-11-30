// Resolve o especificador 'three' (import map do navegador) para a cópia local, nos testes em Node.
const THREE_URL = new URL('../js/vendor/three/three.module.js', import.meta.url).href;
export async function resolve(spec, ctx, next) { if (spec === 'three') return { url: THREE_URL, shortCircuit: true }; return next(spec, ctx); }
