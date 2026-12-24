// Browser files taken from npm packages. The development server maps these URLs
// and the build copies them, so both environments share one layout.
const addons = 'three/examples/jsm/'
export const vendor = {
  'vendor/three/three.module.js': 'three/build/three.module.js',
  'vendor/three/three.core.js': 'three/build/three.core.js',
  'vendor/three/addons/loaders/DRACOLoader.js': addons + 'loaders/DRACOLoader.js',
  'vendor/three/addons/loaders/GLTFLoader.js': addons + 'loaders/GLTFLoader.js',
  'vendor/three/addons/utils/BufferGeometryUtils.js': addons + 'utils/BufferGeometryUtils.js',
  'vendor/three/draco/draco_decoder.wasm': addons + 'libs/draco/gltf/draco_decoder.wasm',
  'vendor/three/draco/draco_wasm_wrapper.js': addons + 'libs/draco/gltf/draco_wasm_wrapper.js',
  'vendor/fonts/orbitron.woff2': '@fontsource/orbitron/files/orbitron-latin-900-normal.woff2',
  'vendor/fonts/exo-2.woff2': '@fontsource/exo-2/files/exo-2-latin-800-italic.woff2',
  'vendor/peerjs.min.js': 'peerjs/dist/peerjs.min.js',
  'vendor/qr.js': 'qrcode-generator/dist/qrcode.mjs',
}
