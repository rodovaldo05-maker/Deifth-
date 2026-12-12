// Permite que testes em Node importem 'three' (mapeado para a cópia local em vendor/, como no importmap)
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
  const url = new URL('../vendor/three/three.module.js', ${JSON.stringify(import.meta.url)}).href;
  export async function resolve(spec, ctx, next) { if (spec === 'three') return { url, shortCircuit: true }; return next(spec, ctx); }
`));
