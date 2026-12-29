import {
  DepthTexture,
  HalfFloatType,
  Matrix4,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type WebGLRenderer,
} from 'three';

/** The floor and glows are on this layer: they must not cast shadows or be mirrored themselves. */
export const EFFECTS_LAYER = 1;

/** Part of the floor (seen from above) that gets a shadow and a reflection. */
export interface GroundArea {
  x: readonly [number, number];
  z: readonly [number, number];
}

const SHADOW_PIXELS = 384;
/** Parts higher than this above the floor throw no shadow on it. */
const SHADOW_HEIGHT = 1.5;
/** The floor fades out over this distance from its edges. */
const RIM = 0.42;

const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLUR = /* glsl */ `
uniform sampler2D map;
uniform vec2 stride;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  sum += texture2D(map, vUv - 4.0 * stride).a * 0.051;
  sum += texture2D(map, vUv - 3.0 * stride).a * 0.0918;
  sum += texture2D(map, vUv - 2.0 * stride).a * 0.12245;
  sum += texture2D(map, vUv - stride).a * 0.1531;
  sum += texture2D(map, vUv).a * 0.1633;
  sum += texture2D(map, vUv + stride).a * 0.1531;
  sum += texture2D(map, vUv + 2.0 * stride).a * 0.12245;
  sum += texture2D(map, vUv + 3.0 * stride).a * 0.0918;
  sum += texture2D(map, vUv + 4.0 * stride).a * 0.051;
  gl_FragColor = vec4(0.0, 0.0, 0.0, sum);
}`;

const FLOOR_VERTEX = /* glsl */ `
uniform mat4 mirror;
varying vec4 vMirror;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vMirror = mirror * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/**
 * A polished floor: the picture from below it, sharp where a product touches the floor and more
 * blurred and fainter the higher the mirrored point is.
 */
const FLOOR_FRAGMENT = /* glsl */ `
uniform sampler2D picture;
uniform sampler2D depth;
uniform sampler2D shade;
uniform mat4 unproject;
uniform vec2 texel;
uniform float gloss;
uniform float darkness;
uniform float level;
uniform vec2 rim;
varying vec4 vMirror;
varying vec2 vUv;
varying vec3 vWorld;

float heightAt(vec2 at) {
  float z = texture2D(depth, at).r;
  if (z > 0.99999) return -1.0;
  vec4 point = unproject * vec4(vec3(at, z) * 2.0 - 1.0, 1.0);
  return max(0.0, point.y / point.w - level);
}

void main() {
  vec2 at = vMirror.xy / vMirror.w;
  // The height of what is mirrored here; next to an edge, of the nearest thing around.
  float height = heightAt(at);
  for (int i = 0; i < 6; i++) {
    if (height >= 0.0) break;
    float turn = float(i) * 1.0472;
    height = heightAt(at + vec2(cos(turn), sin(turn)) * texel * 9.0);
  }
  vec4 sum = vec4(0.0);
  float reflected = 0.0;
  if (height >= 0.0) {
    float radius = 0.6 + min(height, 1.2) * 13.0;
    // A different turn for every pixel hides the pattern of the few samples.
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
    for (int i = 0; i < 14; i++) {
      float turn = float(i) * 2.39996 + noise;
      vec2 offset = vec2(cos(turn), sin(turn)) * sqrt((float(i) + 0.5) / 14.0);
      sum += texture2D(picture, at + offset * texel * radius);
    }
    sum /= 14.0;
    vec3 toEye = normalize(cameraPosition - vWorld);
    float fresnel = mix(0.5, 1.0, pow(1.0 - toEye.y, 3.0));
    reflected = clamp(sum.a, 0.0, 1.0) * gloss * fresnel * exp(-height * 1.9);
  }
  // Fades out towards the edges of the mirrored area.
  vec2 edge = smoothstep(vec2(0.0), rim, vUv) * smoothstep(vec2(0.0), rim, 1.0 - vUv);
  float fade = edge.x * edge.y;
  float shadow = clamp(texture2D(shade, vec2(vUv.x, 1.0 - vUv.y)).a * darkness, 0.0, 0.86) * fade;
  reflected *= fade;
  float alpha = reflected + shadow * (1.0 - reflected);
  if (alpha < 0.002) discard;
  vec3 color = sum.a > 0.001 ? sum.rgb / sum.a : vec3(0.0);
  gl_FragColor = vec4((color * reflected + vec3(0.012, 0.014, 0.02) * shadow * (1.0 - reflected)) / alpha, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface GroundOptions {
  /** Height of the floor. */
  level: number;
  area: GroundArea;
  /** 0 = matt paper, 1 = a mirror. */
  gloss?: number;
  /** How dark the shadow gets where a product touches the floor. */
  darkness?: number;
}

/**
 * The floor under the products. Both the shadow and the reflection are computed from the models
 * themselves every frame, so they follow every movement (a lid that opens, a cup that folds).
 * The canvas stays transparent: the page behind it is the colour of the floor.
 */
export class Ground {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly level: number;
  private readonly eye = new PerspectiveCamera();
  private readonly mirrored: WebGLRenderTarget;
  private readonly shadows: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly below: OrthographicCamera;
  private readonly silhouette: ShaderMaterial;
  private readonly blur: ShaderMaterial;
  private readonly screen = new Scene();
  private readonly flat: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly flatCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor({ level, area, gloss = 0.5, darkness = 1 }: GroundOptions) {
    this.level = level;
    const width = area.x[1] - area.x[0];
    const depth = area.z[1] - area.z[0];
    const centreX = (area.x[0] + area.x[1]) / 2;
    const centreZ = (area.z[0] + area.z[1]) / 2;

    this.mirrored = new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthTexture: new DepthTexture(2, 2) });
    const ratio = depth / width;
    const pixels = [
      Math.round(SHADOW_PIXELS * Math.min(1, 1 / ratio)),
      Math.round(SHADOW_PIXELS * Math.min(1, ratio)),
    ] as const;
    this.shadows = [new WebGLRenderTarget(...pixels), new WebGLRenderTarget(...pixels)];

    // Looks up at the products from below the floor.
    this.below = new OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, SHADOW_HEIGHT);
    this.below.position.set(centreX, level - 0.01, centreZ);
    this.below.up.set(0, 0, 1);
    this.below.lookAt(centreX, level + 1, centreZ);

    this.silhouette = new ShaderMaterial({
      vertexShader: /* glsl */ `
        #include <common>
        void main() {
          #include <begin_vertex>
          #include <project_vertex>
        }`,
      // The closer to the floor, the darker.
      fragmentShader: 'void main() { float near = 1.0 - gl_FragCoord.z; gl_FragColor = vec4(0.0, 0.0, 0.0, near * near * near); }',
      blending: NoBlending,
    });
    this.blur = new ShaderMaterial({
      uniforms: { map: { value: null }, stride: { value: new Vector2() } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: BLUR,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.flat = new Mesh(new PlaneGeometry(2, 2), this.blur);
    this.flat.frustumCulled = false;
    this.screen.add(this.flat);

    const floor = new ShaderMaterial({
      uniforms: {
        picture: { value: this.mirrored.texture },
        depth: { value: this.mirrored.depthTexture },
        shade: { value: this.shadows[0].texture },
        mirror: { value: new Matrix4() },
        unproject: { value: new Matrix4() },
        texel: { value: new Vector2() },
        gloss: { value: gloss },
        darkness: { value: darkness },
        level: { value: level },
        rim: { value: new Vector2(RIM / width, RIM / depth) },
      },
      vertexShader: FLOOR_VERTEX,
      fragmentShader: FLOOR_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(width, depth), floor);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(centreX, level, centreZ);
    this.mesh.renderOrder = -5;
    this.mesh.layers.set(EFFECTS_LAYER);
  }

  /** Makes the floor so wide that it ends `half` to the left and to the right of its middle. */
  setHalfWidth(half: number): void {
    const { mesh, below } = this;
    const { width, height: depth } = mesh.geometry.parameters;
    if (half * 2 === width * mesh.scale.x) return;
    mesh.scale.x = (half * 2) / width;
    below.left = -half;
    below.right = half;
    below.updateProjectionMatrix();
    (mesh.material.uniforms.rim.value as Vector2).set(RIM / (half * 2), RIM / depth);
    // As many pixels per metre as before, so the shadow stays as sharp as it was.
    const [first] = this.shadows;
    const pixels = Math.round((first.height / depth) * half * 2);
    for (const shadow of this.shadows) shadow.setSize(pixels, first.height);
  }

  /**
   * Gets everything ready for the first frame: the graphics card needs another program for the
   * mirrored picture than for the visible one, and all textures. Otherwise a product that comes into
   * view for the first time would make the movement stutter.
   */
  async prepare(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): Promise<void> {
    renderer.setRenderTarget(this.mirrored);
    const mirrored = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await Promise.all([mirrored, renderer.compileAsync(scene, camera)]);
    renderer.shadowMap.needsUpdate = true;
    this.drawShadow(renderer, scene);
    this.drawMirror(renderer, scene, camera);
    renderer.setRenderTarget(null);
  }

  /** Draws the scene on this floor: its shadow, its reflection, then the picture itself. */
  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    const { shadowMap } = renderer;
    shadowMap.autoUpdate = false;
    this.drawShadow(renderer, scene);
    // The shadows products throw on themselves are the same from every side: computed once per frame.
    shadowMap.needsUpdate = true;
    this.drawMirror(renderer, scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  private drawShadow(renderer: WebGLRenderer, scene: Scene): void {
    const [first, second] = this.shadows;
    scene.overrideMaterial = this.silhouette;
    this.paint(renderer, scene, this.below, first);
    scene.overrideMaterial = null;
    // Two passes of different width: a dark core at the contact and a soft surrounding.
    for (const reach of [1.9, 0.9]) {
      this.smear(renderer, first, second, reach / first.width, 0);
      this.smear(renderer, second, first, 0, reach / first.height);
    }
  }

  private smear(renderer: WebGLRenderer, from: WebGLRenderTarget, to: WebGLRenderTarget, x: number, y: number): void {
    this.blur.uniforms.map.value = from.texture;
    (this.blur.uniforms.stride.value as Vector2).set(x, y);
    this.paint(renderer, this.screen, this.flatCamera, to);
  }

  private paint(renderer: WebGLRenderer, what: Object3D, camera: Camera, to: WebGLRenderTarget): void {
    renderer.setRenderTarget(to);
    renderer.render(what, camera);
  }

  private drawMirror(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    const { eye, mirrored, level } = this;
    const { uniforms } = this.mesh.material;
    const size = renderer.getDrawingBufferSize(new Vector2());
    const width = Math.max(2, Math.round(size.x / 2));
    const height = Math.max(2, Math.round(size.y / 2));
    if (mirrored.width !== width || mirrored.height !== height) {
      mirrored.setSize(width, height);
      (uniforms.texel.value as Vector2).set(1 / width, 1 / height);
    }

    // The same eye under the floor, looking up.
    camera.updateMatrixWorld();
    const position = new Vector3().setFromMatrixPosition(camera.matrixWorld);
    const ahead = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const up = new Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    eye.position.set(position.x, 2 * level - position.y, position.z);
    eye.up.set(up.x, -up.y, up.z);
    eye.lookAt(eye.position.x + ahead.x, eye.position.y - ahead.y, eye.position.z + ahead.z);
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    // Its right is our left: a picture that is not centred leans to the other side.
    eye.projectionMatrix.elements[8] *= -1;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    const view = new Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    (uniforms.unproject.value as Matrix4).copy(view).invert();
    (uniforms.mirror.value as Matrix4)
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(view);
    this.paint(renderer, scene, eye, mirrored);
  }
}

/** A glow that is neither mirrored nor throws a shadow. */
export function asEffect<T extends Object3D>(object: T): T {
  object.layers.set(EFFECTS_LAYER);
  return object;
}
