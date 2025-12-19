// Direct import with all paths resolved
import * as THREE from './three.js-master/build/three.module.js';

// Re-export THREE so it can be used
export { THREE };

// Now import GLTFLoader - but first we need to make sure it can find 'three'
// We'll do this by creating a module that provides 'three' to dependent modules

// Since we can't reliably use import maps, we'll import and re-export GLTFLoader
// after ensuring all its dependencies are resolved
import GLTFLoaderRaw from './three.js-master/examples/jsm/loaders/GLTFLoader.js';

// The GLTFLoader class should be the default export or named export
export const GLTFLoader = GLTFLoaderRaw.GLTFLoader || GLTFLoaderRaw;
