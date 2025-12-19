import * as THREE from '../three.js-master/build/three.module.js';
import { GLTFLoader } from '../three.js-master/examples/jsm/loaders/GLTFLoader.js';

// --- Character constants ---
const TORSO_H = 44, TORSO_W = 28, TORSO_D = 14;
const HEAD_H = 18, HEAD_W = 18;
const ARM_H = 38, ARM_W = 14, ARM_D = 14;
const LEG_H = 36, LEG_W = 14, LEG_D = 14;

// Renderer + scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05071a);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 3000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
renderer.shadowMap.enabled = true;

// Lights
const hemi = new THREE.HemisphereLight(0xffffff, 0x222233, 0.6); scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 0.8); dir.position.set(100, 200, 100); dir.castShadow = true; scene.add(dir);

// --- NOISY GROUND / NATURAL FLOOR ---

const groundSize = 20000;
const groundSegments = 200; 
const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize, groundSegments, groundSegments);

for (let i = 0; i < groundGeo.attributes.position.count; i++) {
    const x = groundGeo.attributes.position.getX(i);
    const z = groundGeo.attributes.position.getZ(i);

    const height =
        Math.sin(x * 0.005) * Math.cos(z * 0.005) * 6 +
        Math.random() * 2;

    groundGeo.attributes.position.setY(i, height);
}
groundGeo.computeVertexNormals();

const groundMat = new THREE.MeshStandardMaterial({
    color: 0x081d24,
});

const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const MAP_W = 128, MAP_H = 128, TILE = 64;

const mapGroup = new THREE.Group();
scene.add(mapGroup);
// ----- LOAD GLB MODELS (HILLS + HOUSE) -----

const gltfLoader = new GLTFLoader();

// Helper: safely load a GLB
async function loadGLB(url) {
    return new Promise((resolve, reject) => {
        gltfLoader.load(
            url,
            gltf => resolve(gltf.scene),
            undefined,
            err => {
                console.error("Failed to load:", url, err);
                reject(err);
            }
        );
    });
}

(async () => {
    try {
        // --- Load Hills ---
        const hills = await loadGLB("../assets/hill.glb");
        hills.scale.set(1, 1, 1);
        hills.position.set(0, 0, 0);

        hills.traverse(obj => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material) {
              obj.material.side = THREE.DoubleSide;
            }
          }
        });

        mapGroup.add(hills);

        // Debug: compute bounding box, log size and add a visual helper so we can see where the hills are
        const hillsBBox = new THREE.Box3().setFromObject(hills);
        const hillsSize = hillsBBox.getSize(new THREE.Vector3());
        console.log('Hills bbox min/max', hillsBBox.min, hillsBBox.max);
        console.log('Hills size', hillsSize);

        // If the hills sit below our ground baseline (~8), lift them up so they are visible
        if (hillsBBox.min.y < 8) {
          const delta = 8 - hillsBBox.min.y;
          hills.position.y += delta;
          console.log('Adjusted hills up by', delta);
        }

        // Add a box helper to visualize the hills' bounds
        const helper = new THREE.Box3Helper(new THREE.Box3().setFromObject(hills), 0xffff00);
        mapGroup.add(helper);

        console.log("✓ Hills loaded (with debug helper)");

        // --- Load House ---
        const house = await loadGLB("../assets/scene-3.glb");
        house.scale.set(1, 1, 1);
        house.position.set(30, 8, 20);

        house.traverse(obj => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material) obj.material.side = THREE.DoubleSide;
          }
        });

        mapGroup.add(house);

        // Debug/log and auto-normalize the house so it fits the scene
        try {
          const houseBBox = new THREE.Box3().setFromObject(house);
          const houseSize = houseBBox.getSize(new THREE.Vector3());
          console.log('House bbox min/max', houseBBox.min, houseBBox.max);
          console.log('House size', houseSize);

          // Target max dimension in world units (adjust if you want larger/smaller)
          const TARGET_MAX = 160;
          const currentMax = Math.max(houseSize.x, houseSize.y, houseSize.z);
          if (currentMax > 0 && currentMax > TARGET_MAX) {
            const scaleFactor = TARGET_MAX / currentMax;
            house.scale.multiplyScalar(scaleFactor);
            console.log('Scaled house by', scaleFactor);
          }

          // Recompute bounding box after scaling and ensure the model sits on the ground (y ~= 8)
          const newBBox = new THREE.Box3().setFromObject(house);
          const deltaY = 8 - newBBox.min.y;
          if (Math.abs(deltaY) > 0.001) {
            house.position.y += deltaY;
            console.log('Adjusted house vertical position by', deltaY);
          }
        } catch (e) {
          console.warn('House normalization failed:', e);
        }

        console.log("✓ House loaded");
    } catch (err) {
        console.error("Error loading GLBs:", err);
    }
})();

const matGrass = new THREE.MeshStandardMaterial({ color: 0x3fb46a });
const matDirt = new THREE.MeshStandardMaterial({ color: 0x7a5a3a });
const matRock = new THREE.MeshStandardMaterial({ color: 0x6b5f5a });
const matHouse = new THREE.MeshStandardMaterial({ color: 0xd26b6b });
const matHouseRoof = new THREE.MeshStandardMaterial({ color: 0xb22222 });
const matHouseDoor = new THREE.MeshStandardMaterial({ color: 0x7b4f24 });
const matHouseWindow = new THREE.MeshStandardMaterial({ color: 0xffffcc, transparent: true, opacity: 0.7 });

function addNoisyVoxelMountain(cx, cz, radiusBlocks, maxHeightBlocks, voxelSize) {
  function voxelHeight(x, z) {
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.sqrt(dx*dx + dz*dz);
    const maxDist = radiusBlocks * voxelSize;
    if(dist > maxDist) return 0;
    const falloff = 1 - dist / maxDist;
    const noise = (Math.sin(x*0.1)*Math.cos(z*0.1)*0.5 + 0.5) * 0.3;
    return Math.floor((falloff + noise) * maxHeightBlocks);
  }

  for(let bx = -radiusBlocks; bx <= radiusBlocks; bx++) {
    for(let bz = -radiusBlocks; bz <= radiusBlocks; bz++) {
      const worldX = cx + bx * voxelSize;
      const worldZ = cz + bz * voxelSize;
      const columnHeight = voxelHeight(worldX, worldZ);

      for(let by = 0; by < columnHeight; by++) {
        const neighbors = [
          voxelHeight(worldX + voxelSize, worldZ),
          voxelHeight(worldX - voxelSize, worldZ),
          voxelHeight(worldX, worldZ + voxelSize),
          voxelHeight(worldX, worldZ - voxelSize),
          by > 0 ? columnHeight : 0,
          voxelHeight(worldX, worldZ) > by + 1 ? 1 : 0
        ];
        const isSurface = neighbors.some(nh => nh <= by);
        if(isSurface) {
          const voxel = new THREE.Mesh(
            new THREE.BoxGeometry(voxelSize, voxelSize, voxelSize),
            matRock
          );
          voxel.castShadow = true;
          voxel.position.set(worldX, 8 + voxelSize/2 + by * voxelSize, worldZ);
          mapGroup.add(voxel);
        }
      }
    }
  }
}

function addLayeredMountain(cx, cz, radiusUnits, heightLayers){
  const layerThickness = TILE * 0.32;
  for(let layer=0; layer<heightLayers; layer++){
    const r = Math.max(1, radiusUnits - layer);
    const sizeX = r * TILE * 0.75;
    const sizeZ = r * TILE * 0.75;
    const geom = new THREE.BoxGeometry(sizeX, layerThickness, sizeZ);
    const mat = (heightLayers - layer) > 2 ? matRock : matDirt;
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(cx, (layer * layerThickness) + layerThickness/2 + 8, cz);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mapGroup.add(mesh);
  }
}

function addBlockyHouse(x, z) {
  const blockSize = 20;

  const houseWidth = 7;
  const houseDepth = 5;
  const houseHeight = 5;

  const house = new THREE.Group();

  // Materials
  const matBeam = new THREE.MeshStandardMaterial({ color: 0x3a1f0b });
  const matInnerWall = new THREE.MeshStandardMaterial({ color: 0xd8c3a5 });
  const matRoof = new THREE.MeshStandardMaterial({ color: 0xb22222 });
  const matBench = new THREE.MeshStandardMaterial({ color: 0x4a2c0a });
  const matLight = new THREE.MeshStandardMaterial({ color: 0xffffcc, emissive: 0xffffaa, emissiveIntensity: 0.8 });

  function createCube(material, scaleX = 1, scaleY = 1, scaleZ = 1) {
    const geo = new THREE.BoxGeometry(blockSize, blockSize, blockSize);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.scale.set(scaleX, scaleY, scaleZ);
    return mesh;
  }

  const beamWidth = 0.4;
  const beamDepth = 1.2;

  function addBeam(px, pz, scaleX, scaleZ) {
    for (let by = 0; by < houseHeight; by++) {
      const y = 8 + blockSize / 2 + by * blockSize;
      const beam = createCube(matBeam, scaleX, 1, scaleZ);
      beam.position.set(px, y, pz);
      house.add(beam);
    }
  }

  const halfW = houseWidth / 2;
  const halfD = houseDepth / 2;

  addBeam(
    x + (0 - halfW) * blockSize - (beamWidth * blockSize) / 2,
    z + (0 - halfD) * blockSize - (beamDepth * blockSize) / 2,
    beamWidth,
    beamDepth
  );
  addBeam(
    x + (0 - halfW) * blockSize,
    z + (0 - halfD) * blockSize - (beamDepth * blockSize) / 2,
    beamDepth,
    beamWidth
  );

  addBeam(
    x + (houseWidth - 1 - halfW) * blockSize + (beamWidth * blockSize) / 2,
    z + (0 - halfD) * blockSize - (beamDepth * blockSize) / 2,
    beamWidth,
    beamDepth
  );
  addBeam(
    x + (houseWidth - 1 - halfW) * blockSize,
    z + (0 - halfD) * blockSize - (beamDepth * blockSize) / 2,
    beamDepth,
    beamWidth
  );

  const doorX1 = x + (Math.floor(houseWidth / 2) - 1 - halfW) * blockSize;
  const doorX2 = x + (Math.floor(houseWidth / 2) - halfW) * blockSize;
  const doorZ = z + (0 - halfD) * blockSize - (beamDepth * blockSize) / 2;

  addBeam(doorX1, doorZ, beamWidth, beamDepth);
  addBeam(doorX2, doorZ, beamWidth, beamDepth);

  for (let by = 0; by < houseHeight; by++) {
    for (let bx = 0; bx < houseWidth; bx++) {
      for (let bz = 0; bz < houseDepth; bz++) {
        const doorX1Index = Math.floor(houseWidth / 2) - 1;
        const doorX2Index = doorX1Index + 1;
        if (bz === 0 && (bx === doorX1Index || bx === doorX2Index) && by < 3) continue;

        if (
          bx === 0 || bx === houseWidth - 1 ||
          bz === 0 || bz === houseDepth - 1
        ) continue;

        const posX = x + (bx - halfW) * blockSize;
        const posZ = z + (bz - halfD) * blockSize;

        const innerBlock = createCube(matInnerWall);
        innerBlock.position.set(posX, 8 + blockSize / 2 + by * blockSize, posZ);
        house.add(innerBlock);
      }
    }
  }

  const porchWidth = 3;
  const porchDepth = 2;
  const porchXStart = Math.floor(houseWidth / 2) - Math.floor(porchWidth / 2);
  for (let bx = porchXStart; bx < porchXStart + porchWidth; bx++) {
    for (let bz = 0; bz < porchDepth; bz++) {
      const floorBlock = createCube(matBeam);
      floorBlock.position.set(
        x + (bx - halfW) * blockSize,
        8 + blockSize / 2,
        z + (bz - halfD) * blockSize
      );
      house.add(floorBlock);
    }
  }

  const stepWidth = 3;
  const stepDepth = 2;
  const stepHeight = 2;
  for (let layer = 0; layer < stepHeight; layer++) {
    for (let bx = 0; bx < stepWidth; bx++) {
      for (let bz = 0; bz < stepDepth; bz++) {
        const stepBlock = createCube(matInnerWall);
        stepBlock.position.set(
          x + (bx + porchXStart - halfW) * blockSize,
          8 + layer * blockSize,
          z + (-(layer + 1) + (bz - halfD)) * blockSize
        );
        house.add(stepBlock);
      }
    }
  }

  const roofLayers = 5;
  const frontZ = houseDepth / 2 + 1;

  for (let layer = 0; layer < roofLayers; layer++) {
    const layerWidth = houseWidth + 2 - layer * 2;
    const y = 8 + (houseHeight + layer) * blockSize + blockSize / 2;

    for (let bx = 0; bx < layerWidth; bx++) {
      const roofBlockFront = createCube(matRoof);
      roofBlockFront.position.set(
        x + (bx - layerWidth / 2) * blockSize,
        y,
        z + (frontZ - layer) * blockSize
      );
      house.add(roofBlockFront);

      const roofBlockBack = createCube(matRoof);
      roofBlockBack.position.set(
        x + (bx - layerWidth / 2) * blockSize,
        y,
        z + (-frontZ + layer) * blockSize
      );
      house.add(roofBlockBack);
    }
  }

  for (let bx = 0; bx < 2; bx++) {
    const bench = createCube(matBench);
    bench.scale.set(1, 0.25, 1);
    bench.position.set(
      x + (houseWidth / 2 + 1 + bx) * blockSize - halfW * blockSize,
      8 + blockSize * 0.25 / 2,
      z + (houseDepth / 2 - 1) * blockSize
    );
    house.add(bench);
  }

  const lightCube = createCube(matLight);
  lightCube.scale.set(0.5, 0.5, 0.5);
  lightCube.position.set(
    x,
    8 + blockSize * 2,
    z - blockSize / 4
  );
  house.add(lightCube);

  mapGroup.add(house);
}

// Clear previous map
while(mapGroup.children.length) mapGroup.remove(mapGroup.children[0]);

// Spawn area
const spawnFlatRadius = 800;
const spawnFlatCircle = new THREE.Mesh(
  new THREE.CircleGeometry(spawnFlatRadius, 64),
  matGrass
);
spawnFlatCircle.rotation.x = -Math.PI / 2;
spawnFlatCircle.position.y = 8;
mapGroup.add(spawnFlatCircle);

const spawnRingThickness = 120;
const spawnRing = new THREE.Mesh(
  new THREE.RingGeometry(spawnFlatRadius, spawnFlatRadius + spawnRingThickness, 64),
  matDirt
);
spawnRing.rotation.x = -Math.PI / 2;
spawnRing.position.y = 8;
mapGroup.add(spawnRing);

addLayeredMountain(500, -300, 10, 6);

const mountainCenterX = 0;
const mountainCenterZ = -500;
const mountainRadiusBlocks = 10;
const mountainMaxHeightBlocks = 20;
const voxelSize = 16;
addNoisyVoxelMountain(mountainCenterX, mountainCenterZ, mountainRadiusBlocks, mountainMaxHeightBlocks, voxelSize);

const waterfallHeight = mountainMaxHeightBlocks * voxelSize * 0.9;
const waterfallWidth = 30;
const waterfallGeometry = new THREE.PlaneGeometry(waterfallWidth, waterfallHeight);
const waterfallMaterial = new THREE.MeshStandardMaterial({
  color: 0x3db2ff,
  transparent: true,
  opacity: 0.8,
  side: THREE.DoubleSide,
  roughness: 0.1,
  metalness: 0.0,
});
const waterfall = new THREE.Mesh(waterfallGeometry, waterfallMaterial);
const waterfallX = mountainCenterX + mountainRadiusBlocks * voxelSize + waterfallWidth / 2;
const waterfallY = 8 + waterfallHeight / 2;
const waterfallZ = mountainCenterZ;
waterfall.position.set(waterfallX, waterfallY, waterfallZ);
waterfall.rotation.y = Math.PI;
waterfall.receiveShadow = true;
mapGroup.add(waterfall);

addBlockyHouse(130, 120);

// Player/model setup
const player = new THREE.Group();
scene.add(player);
player.position.set(0, 30, 0);

const matTorso = new THREE.MeshStandardMaterial({ color: 0x8d8d8d });
const matHead = new THREE.MeshStandardMaterial({ color: 0xd5d5d5 });
const matArm = new THREE.MeshStandardMaterial({ color: 0xa6a6a6 });
const matLeg = new THREE.MeshStandardMaterial({ color: 0x9b9b9b });

const bodyGroup = new THREE.Group();
player.add(bodyGroup);
bodyGroup.scale.set(0.75, 0.75, 0.75);

const torso = new THREE.Mesh(new THREE.BoxGeometry(TORSO_W, TORSO_H, TORSO_D), matTorso);
torso.castShadow = true; torso.receiveShadow = true;
torso.position.set(0, LEG_H + TORSO_H / 2, 0);
bodyGroup.add(torso);

const headRadius = HEAD_W / 2;
const headHeight = HEAD_H;
const bevelThickness = headRadius * 0.2;

const cylinderHeight = headHeight - 2 * bevelThickness;
const cylinderGeo = new THREE.CylinderGeometry(headRadius, headRadius, cylinderHeight, 64, 1, false);
const cylinderMesh = new THREE.Mesh(cylinderGeo, matHead);
cylinderMesh.castShadow = true;
cylinderMesh.receiveShadow = true;

const torusRadius = headRadius - bevelThickness;

const topBevel = new THREE.Mesh(
  new THREE.TorusGeometry(torusRadius, bevelThickness, 16, 100),
  matHead
);
topBevel.rotation.x = Math.PI / 2;
topBevel.position.y = cylinderHeight / 2;
topBevel.castShadow = true;
topBevel.receiveShadow = true;

const bottomBevel = new THREE.Mesh(
  new THREE.TorusGeometry(torusRadius, bevelThickness, 16, 100),
  matHead
);
bottomBevel.rotation.x = Math.PI / 2;
bottomBevel.position.y = -cylinderHeight / 2;
bottomBevel.castShadow = true;
bottomBevel.receiveShadow = true;

const capHeight = bevelThickness * .982;
const capRadius = torusRadius - bevelThickness * 0.1;

const topCapGeo = new THREE.CylinderGeometry(capRadius, capRadius, capHeight, 64, 1, false);
const topCapMesh = new THREE.Mesh(topCapGeo, matHead);
topCapMesh.position.y = cylinderHeight / 2 + capHeight / 2;
topCapMesh.castShadow = true;
topCapMesh.receiveShadow = true;

const headGroup = new THREE.Group();
headGroup.add(cylinderMesh, topBevel, bottomBevel, topCapMesh);

const invScale = 1 / bodyGroup.scale.x;
headGroup.scale.set(invScale, invScale, invScale);

const torsoTop = torso.position.y + (TORSO_H * bodyGroup.scale.y) / 2;
headGroup.position.set(0, torsoTop + headHeight / 2, 0);
bodyGroup.add(headGroup);

let head = headGroup;

const SHOULDER_X = TORSO_W * 0.5 + 7;
const SHOULDER_Y = LEG_H + TORSO_H * 1;

const armGeom = new THREE.BoxGeometry(ARM_W, ARM_H, ARM_D);
armGeom.translate(0, -ARM_H / 2, 0);

const leftShoulder = new THREE.Group(); leftShoulder.position.set(-SHOULDER_X, SHOULDER_Y, 0); bodyGroup.add(leftShoulder);
const leftArm = new THREE.Mesh(armGeom, matArm); leftArm.castShadow = true; leftShoulder.add(leftArm);

const rightShoulder = new THREE.Group(); rightShoulder.position.set(SHOULDER_X, SHOULDER_Y, 0); bodyGroup.add(rightShoulder);
const rightArm = new THREE.Mesh(armGeom, matArm); rightArm.castShadow = true; rightShoulder.add(rightArm);

const legGeom = new THREE.BoxGeometry(LEG_W, LEG_H, LEG_D);
legGeom.translate(0, -LEG_H / 2, 0);
const leftLeg = new THREE.Mesh(legGeom, matLeg); leftLeg.castShadow = true; leftLeg.position.set(-TORSO_W / 4, LEG_H, 0);
const rightLeg = new THREE.Mesh(legGeom, matLeg); rightLeg.castShadow = true; rightLeg.position.set(TORSO_W / 4, LEG_H, 0);
bodyGroup.add(leftLeg); bodyGroup.add(rightLeg);

// Controls state
let yaw = 0, pitch = 0.25;
let zoomDist = 160;
const minZoom = 0, maxZoom = 420;
let rotating = false, lastX = 0, lastY = 0;
let camLeft = 0, camRight = 0;
const keys = { w:0, a:0, s:0, d:0 };

// Player initial vertical position
let verticalPosition = 50;

// Collision system
let collisionBoxes = [];

function updateCollisionBoxes() {
  collisionBoxes = [];
  mapGroup.traverse(child => {
    if (child.isMesh) {
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      const box = child.geometry.boundingBox.clone();
      const worldPos = child.getWorldPosition(new THREE.Vector3());
      box.min.add(worldPos);
      box.max.add(worldPos);

      const width = box.max.x - box.min.x;
      const height = box.max.y - box.min.y;
      const depth = box.max.z - box.min.z;

      if (width < 1 || height < 1 || depth < 1) return;
      if (width > 2000 && height < 50) return;

      collisionBoxes.push(box);
    }
  });
}

const playerBox = new THREE.Box3();

function updatePlayerBox() {
  const playerWidth = TORSO_W * 0.7;
  const playerDepth = TORSO_D * 0.7;
  const playerHeight = (LEG_H + TORSO_H) * 0.75;

  const min = new THREE.Vector3(
    player.position.x - playerWidth/2,
    player.position.y,
    player.position.z - playerDepth/2
  );
  const max = new THREE.Vector3(
    player.position.x + playerWidth/2,
    player.position.y + playerHeight,
    player.position.z + playerDepth/2
  );

  playerBox.set(min, max);
}

function movePlayer(dx, dz) {
  updatePlayerBox();

  const boxX = playerBox.clone();
  boxX.min.x += dx;
  boxX.max.x += dx;

  let blockedX = false;
  for (const box of collisionBoxes) {
    if (boxX.intersectsBox(box)) {
      blockedX = true;
      break;
    }
  }
  if (!blockedX) player.position.x += dx;

  const boxZ = playerBox.clone();
  boxZ.min.z += dz;
  boxZ.max.z += dz;

  let blockedZ = false;
  for (const box of collisionBoxes) {
    if (boxZ.intersectsBox(box)) {
      blockedZ = true;
      break;
    }
  }
  if (!blockedZ) player.position.z += dz;
}

document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k in keys) keys[k] = 1;
  if (e.key === 'ArrowLeft') camLeft = 1;
  else if (e.key === 'ArrowRight') camRight = 1;
});
document.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k in keys) keys[k] = 0;
  if (e.key === 'ArrowLeft') camLeft = 0;
  else if (e.key === 'ArrowRight') camRight = 0;
});

window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
    }
}, { passive: false });

renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('mousedown', e => {
  if(e.button === 2){ rotating = true; lastX = e.clientX; lastY = e.clientY; }
});
window.addEventListener('mouseup', () => rotating = false);
window.addEventListener('mousemove', e => {
  if(rotating){
    const dx = (e.clientX - lastX) * 0.005;
    const dy = (e.clientY - lastY) * 0.005;
    yaw -= dx;
    pitch = Math.max(0.05, Math.min(Math.PI/2 - 0.1, pitch - dy));
    lastX = e.clientX;
    lastY = e.clientY;
  }
});

window.addEventListener('wheel', e => {
  zoomDist += e.deltaY * 0.4;
  zoomDist = Math.max(minZoom, Math.min(maxZoom, zoomDist));
});

let cursedMode = false;

updateCollisionBoxes();

let lastTime = performance.now();

function animate() {
  const now = performance.now();
  const dt = Math.min(50, now - lastTime)/1000;
  lastTime = now;

  let forward = 0, right = 0;
  if(keys.w) forward -= 1;
  if(keys.s) forward += 1;
  if(keys.a) right -= 1;
  if(keys.d) right += 1;

  const len = Math.hypot(forward, right);
  if(len > 0){ forward /= len; right /= len; }

  const moveSpeed = 120 * dt;
  const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
  const mvx = (dirX * forward + dirZ * right) * moveSpeed;
  const mvz = (dirZ * forward - dirX * right) * moveSpeed;

  movePlayer(mvx, mvz);

  const t = now * 0.004;
  const moving = len > 0;
  const swing = Math.sin(t * (moving ? 8 : 2)) * (moving ? 0.8 : 0.15);
  leftArm.rotation.x = swing;
  rightArm.rotation.x = -swing;
  leftLeg.rotation.x = -swing;
  rightLeg.rotation.x = swing;

  const torsoTop = torso.position.y + (TORSO_H * bodyGroup.scale.y)/2;
  head.position.y = torsoTop + HEAD_H/2 + 8;

  if(cursedMode){
    torso.material.color.setHex(0x7a2f7a);
    head.traverse(n => { if(n.isMesh && n.material && n.material.color) n.material.color.setHex(0xffb3b3); });
    leftArm.rotation.z = Math.sin(t*9)*12;
    rightArm.rotation.z = Math.cos(t*8)*1.1;
    leftLeg.rotation.z = Math.cos(t*7)*0.6;
    rightLeg.rotation.z = Math.sin(t*6)*0.6;
    torso.rotation.x = Math.sin(t*3)*0.08;
    head.rotation.y = Math.sin(t*4)*0.6;
  } else {
    torso.material.color.setHex(0x8d8d8d);
    head.traverse(n => { if(n.isMesh && n.material && n.material.color) n.material.color.setHex(0xd5d5d5); });
    leftArm.rotation.z = 0;
    rightArm.rotation.z = 0;
    leftLeg.rotation.z = 0;
    rightLeg.rotation.z = 0;
    torso.rotation.x = 0;
    head.rotation.y = 0;
  }

  yaw += (camRight - camLeft) * 1.8 * dt;

  const headWorldPos = new THREE.Vector3();
  head.getWorldPosition(headWorldPos);

  const playerPivot = new THREE.Vector3(
    player.position.x,
    player.position.y + (LEG_H + TORSO_H/2) * bodyGroup.scale.y,
    player.position.z
  );

  if(zoomDist <= 8){
    camera.position.lerp(new THREE.Vector3(headWorldPos.x, headWorldPos.y-2, headWorldPos.z), 0.6);
    camera.rotation.set(0,0,0);
    const lookDir = new THREE.Vector3(Math.sin(yaw), Math.tan(-pitch), Math.cos(yaw)).normalize();
    camera.lookAt(headWorldPos.x + lookDir.x*10, headWorldPos.y + lookDir.y*10, headWorldPos.z + lookDir.z*10);
    player.visible = false;
  } else {
    player.visible = true;
    const cosP = Math.cos(pitch);
    const camX = playerPivot.x + Math.sin(yaw) * zoomDist * cosP;
    const camY = playerPivot.y + zoomDist * Math.sin(pitch);
    const camZ = playerPivot.z + Math.cos(yaw) * zoomDist * cosP;
    camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.14);
    camera.lookAt(playerPivot.x, playerPivot.y, playerPivot.z);
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
