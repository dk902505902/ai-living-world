import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { CelestialLightingState } from '../time/CelestialLighting';

const DOME_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunStrength;
  uniform float uExposure;
  varying vec3 vDir;

  vec3 aces(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSRGB(vec3 c) {
    return mix(
      c * 12.92,
      1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
      step(vec3(0.0031308), c)
    );
  }

  void main() {
    float h = clamp(vDir.y, 0.0, 1.0);
    // Deep teal zenith fading into a warm pale-gold horizon haze
    float grad = pow(smoothstep(0.0, 0.46, h), 0.72);
    vec3 col = mix(uHorizon, uZenith, grad);

    // Soft golden sun bloom wrapped around the sun direction
    float sunDot = max(dot(vDir, normalize(uSunDir)), 0.0);
    float glow = pow(sunDot, 8.0) * 0.5 + pow(sunDot, 48.0) * 1.1;
    col += uSunColor * glow * uSunStrength;

    // Thin warm horizon band anchors the diorama plate
    col += uSunColor * 0.1 * smoothstep(0.2, 0.0, abs(h - 0.015));

    gl_FragColor = vec4(linearToSRGB(aces(col * uExposure)), 1.0);
  }
`;

const CLOUD_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    mat4 instance = mat4(1.0);
    #ifdef USE_INSTANCING
      instance = instanceMatrix;
    #endif
    vec4 world = modelMatrix * instance * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * mat3(instance) * normal);
    vViewDir = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const CLOUD_FRAGMENT = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  vec3 aces(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSRGB(vec3 c) {
    return mix(
      c * 12.92,
      1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
      step(vec3(0.0031308), c)
    );
  }

  void main() {
    vec3 n = normalize(vNormalW);
    // Soft three-tone storybook shading: cool shadowed belly, creamy body, sunlit crown
    float up = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    float shade = smoothstep(0.52, 0.94, up);
    vec3 col = mix(uBottomColor, uTopColor, shade);

    float sun = pow(max(dot(n, normalize(uSunDir)), 0.0), 1.6);
    col += uSunColor * sun * 0.22;

    // Gentle rim brightening toward the silhouette edges keeps puffs soft
    float rim = pow(1.0 - clamp(dot(n, normalize(vViewDir)), 0.0, 1.0), 2.4);
    col += uTopColor * rim * 0.1;

    gl_FragColor = vec4(linearToSRGB(aces(col)), uOpacity);
  }
`;

/**
 * Cozy stylized storybook sky: a single gradient dome (1 draw call) plus one instanced
 * low-poly cloud field (1 draw call). Zero render targets, zero extra shadow maps and
 * no per-frame buffer uploads — the dome is re-tinted through uniforms at ~10 Hz and the
 * clouds drift by rotating their parent group.
 *
 * The dome writes no depth (renderOrder -1000, depthTest off) so it stays visible behind
 * every region regardless of the adaptive camera far plane on 4 GB mobile devices.
 */
export class StylizedSky {
  readonly group = new THREE.Group();
  private readonly domeMaterial: THREE.ShaderMaterial;
  private readonly cloudMaterial: THREE.ShaderMaterial;
  private readonly cloudMesh: THREE.InstancedMesh;
  private readonly baseCloudMatrices: THREE.Matrix4[] = [];
  private readonly cloudPivot = new THREE.Group();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpHorizon = new THREE.Color();
  private readonly tmpCloudTop = new THREE.Color();
  private readonly tmpCloudBottom = new THREE.Color();
  private readonly nightTint = new THREE.Color(0x8fa6cc);
  private readonly warmWhite = new THREE.Color(0xfff6e9);
  private cloudCount = 24;

  constructor(tracker: ResourceTracker, quality: GraphicsQuality) {
    this.group.name = 'StylizedSky';

    this.domeMaterial = tracker.trackMaterial(
      new THREE.ShaderMaterial({
        name: 'StylizedSkyGradient',
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: {
          uZenith: { value: new THREE.Color(0x1f6fae) },
          uHorizon: { value: new THREE.Color(0xf3d3a0) },
          uSunColor: { value: new THREE.Color(0xffd79a) },
          uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.4) },
          uSunStrength: { value: 0.55 },
          uExposure: { value: 1.0 },
        },
        vertexShader: DOME_VERTEX,
        fragmentShader: SKY_FRAGMENT,
      })
    );

    const dome = new THREE.Mesh(
      tracker.trackGeometry(new THREE.SphereGeometry(88, 24, 14)),
      this.domeMaterial
    );
    dome.name = 'SkyGradientDome';
    dome.renderOrder = -1000;
    dome.frustumCulled = false;
    this.group.add(dome);

    // Instanced cloud puffs with a custom cheap two-tone shader (no lighting cost)
    this.cloudMaterial = tracker.trackMaterial(
      new THREE.ShaderMaterial({
        name: 'StylizedCloudPuffs',
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTopColor: { value: new THREE.Color(0xf3e8d4) },
          uBottomColor: { value: new THREE.Color(0x93a6c2) },
          uSunColor: { value: new THREE.Color(0xffd9a0) },
          uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.4) },
          uOpacity: { value: 0.96 },
        },
        vertexShader: CLOUD_VERTEX,
        fragmentShader: CLOUD_FRAGMENT,
      })
    );

    const maxClouds = 42;
    const puffGeo = tracker.trackGeometry(new THREE.IcosahedronGeometry(1, 1));
    this.cloudMesh = new THREE.InstancedMesh(puffGeo, this.cloudMaterial, maxClouds);
    this.cloudMesh.name = 'StylizedLowPolyClouds';
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.castShadow = false;
    this.cloudMesh.receiveShadow = false;
    this.cloudMesh.renderOrder = -900;

    // Deterministic cumulus banks spread low across the visible sky band (~15-25° elevation)
    const clusterCenters: Array<[number, number, number, number]> = [
      [-38, 22, 52, 1.25],
      [30, 27, 62, 1.5],
      [58, 18, -30, 1.15],
      [-20, 25, -64, 1.35],
      [-62, 20, -16, 1.2],
      [6, 29, 70, 1.3],
      [46, 24, 44, 1.2],
    ];
    const dummy = new THREE.Object3D();
    let seed = 2417;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    let index = 0;
    for (const [cx, cy, cz, spread] of clusterCenters) {
      const puffs = 5;
      for (let p = 0; p < puffs && index < maxClouds; p++) {
        const angle = (p / puffs) * Math.PI * 2 + rand() * 0.8;
        const dist = (p === 0 ? 0 : 3.0 + rand() * 3.2) * spread;
        dummy.position.set(
          cx + Math.cos(angle) * dist,
          cy + (rand() - 0.5) * 2.0 * spread,
          cz + Math.sin(angle) * dist * 0.7
        );
        const sx = (4.4 + rand() * 3.2) * spread;
        dummy.scale.set(sx, sx * (0.4 + rand() * 0.16), sx * (0.72 + rand() * 0.26));
        dummy.rotation.set(rand() * 0.4, rand() * Math.PI, rand() * 0.3);
        dummy.updateMatrix();
        this.cloudMesh.setMatrixAt(index, dummy.matrix);
        this.baseCloudMatrices.push(dummy.matrix.clone());
        index++;
      }
    }
    this.cloudMesh.count = index;
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudPivot.add(this.cloudMesh);
    this.group.add(this.cloudPivot);

    this.setQuality(quality);
  }

  setQuality(quality: GraphicsQuality): void {
    const preset = GRAPHICS_PRESETS[quality];
    const target = quality === 'performance' ? 14 : quality === 'balanced' ? 24 : 35;
    this.cloudCount = Math.min(target, this.baseCloudMatrices.length);
    this.cloudMesh.count = preset.stylizedSky ? this.cloudCount : 0;
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.cloudMesh.visible = preset.stylizedSky;
  }

  /**
   * Recolors the dome and clouds from the celestial + weather state, and drifts them.
   * Called at ~10-60 Hz from DayNightManager without allocating.
   */
  update(
    dt: number,
    elapsed: number,
    celestial: CelestialLightingState,
    _playerX: number,
    _playerZ: number,
    cloudOcclusion = 0
  ): void {
    this.cloudPivot.rotation.y += dt * 0.006;
    this.cloudPivot.position.y = Math.sin(elapsed * 0.05) * 0.6;

    const uniforms = this.domeMaterial.uniforms;
    // Deeper, saturated teal zenith above the pale warm horizon haze
    this.tmpColor.copy(celestial.skyColor);
    this.tmpColor.offsetHSL(0.01, 0.28, -0.19);
    (uniforms.uZenith.value as THREE.Color).copy(this.tmpColor);

    this.tmpHorizon.copy(celestial.fogColor);
    this.tmpHorizon.lerp(this.tmpColor, 0.16);
    this.tmpHorizon.offsetHSL(0.0, 0.08, 0.03);
    (uniforms.uHorizon.value as THREE.Color).copy(this.tmpHorizon);

    (uniforms.uSunColor.value as THREE.Color).copy(celestial.directLightColor);
    (uniforms.uSunDir.value as THREE.Vector3).copy(celestial.sunDir);
    uniforms.uSunStrength.value =
      (0.16 + celestial.sunElevation * 0.6) * (1 - cloudOcclusion * 0.7);

    // Warm sunlit cloud crowns, cool lavender-gray bellies, deep indigo at night
    const cloudUniforms = this.cloudMaterial.uniforms;
    this.tmpCloudTop
      .copy(celestial.directLightColor)
      .lerp(this.warmWhite, 0.72 * (1 - celestial.nightFactor * 0.78));
    this.tmpCloudTop.lerp(this.nightTint, celestial.nightFactor * 0.62);
    this.tmpCloudTop.multiplyScalar(1 - celestial.nightFactor * 0.42);
    (cloudUniforms.uTopColor.value as THREE.Color).copy(this.tmpCloudTop);

    this.tmpCloudBottom.copy(celestial.skyColor).offsetHSL(0.01, 0.06, -0.09);
    this.tmpCloudBottom.lerp(this.nightTint, celestial.nightFactor * 0.62);
    this.tmpCloudBottom.multiplyScalar(1 - celestial.nightFactor * 0.5);
    (cloudUniforms.uBottomColor.value as THREE.Color).copy(this.tmpCloudBottom);

    (cloudUniforms.uSunColor.value as THREE.Color).copy(celestial.directLightColor);
    (cloudUniforms.uSunDir.value as THREE.Vector3).copy(celestial.sunDir);
    cloudUniforms.uOpacity.value = THREE.MathUtils.lerp(0.97, 0.72, celestial.nightFactor);
  }
}
