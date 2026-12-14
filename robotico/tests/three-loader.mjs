// Permite que testes em Node importem 'three' e 'three/addons/…' (mapeados para a cópia local em vendor/, como no importmap)
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
  const base = ${JSON.stringify(import.meta.url)};
  const url = new URL('../vendor/three/three.module.js', base).href;
  const addons = new URL('../vendor/three/addons/', base).href;
  export async function resolve(spec, ctx, next) {
    if (spec === 'three') return { url, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: addons + spec.slice(13), shortCircuit: true };
    return next(spec, ctx);
  }
`));
