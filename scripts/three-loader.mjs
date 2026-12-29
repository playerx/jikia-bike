// Node loader: resolves the game's import map ('three' = the WebGPU build in public/vendor) and stubs the DOM bits the model code touches.
import { register } from 'node:module'; import { pathToFileURL } from 'node:url';
register(new URL('./three-resolver.mjs', import.meta.url).href, pathToFileURL('./'));
const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 100 }) : typeof k === 'symbol' ? undefined : (k in t ? t[k] : () => undefined), set: (t, k, v) => { t[k] = v; return true; } }); // a 2D context that draws nothing
globalThis.document = { createElement: () => ({ getContext: () => ctx, width: 0, height: 0, toDataURL: () => '' }) }; globalThis.self = globalThis; globalThis.navigator ??= {};
