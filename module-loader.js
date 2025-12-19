// Patch Module.prototype.constructor to intercept bare 'three' imports
const originalFetch = fetch;
globalThis.fetch = function(...args) {
  const url = args[0];
  if (typeof url === 'string' && url.includes('three') && !url.includes('./') && !url.includes('../') && !url.includes('http')) {
    args[0] = url.replace(/^three/, './three.js-master/build/three.module.js')
                  .replace(/^three\//, './three.js-master/');
  }
  return originalFetch.apply(this, args);
};

// Also handle import.meta.resolve if available
if (import.meta && import.meta.resolve) {
  const originalResolve = import.meta.resolve;
  import.meta.resolve = function(specifier) {
    if (specifier === 'three') {
      return originalResolve('./three.js-master/build/three.module.js');
    } else if (specifier.startsWith('three/')) {
      return originalResolve('./three.js-master/' + specifier.slice(6));
    }
    return originalResolve(specifier);
  };
}
