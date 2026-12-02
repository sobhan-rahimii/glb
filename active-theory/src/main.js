import './style.css';
import * as THREE from 'three';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mount = document.querySelector('#scene');
const loader = document.querySelector('#loader');
let renderer, scene, camera, sculpture, particles, dust, ringMaterial;
let width = innerWidth, height = innerHeight;
let pointer = new THREE.Vector2(), smoothPointer = new THREE.Vector2();
let scrollTarget = 0, scrollValue = 0;
let isVisible = true, currentPanel = null;
const clock = new THREE.Clock();
const cleanups = [];

function makeEnvironment() {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#070a0d');
  const shell = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 24), new THREE.MeshBasicMaterial({ color: '#202429', side: THREE.BackSide }));
  room.add(shell);
  const strips = [
    [-4, 5, 3, 1.1, 8, '#b8d5ea', 4],
    [5, 1, 1, .7, 7, '#cce0d4', 3],
    [-5, -2, 1, 1.2, 5, '#34e4d7', 5],
    [-2, 4, -4, .45, 6, '#2b48ff', 5],
    [4, -3, -3, 1, 5, '#779fde', 2],
    [0, -6, 3, 5, .15, '#f2e7d4', 5],
    [3, 5, 3, 1, 3, '#c8a9b5', 2],
    [-1, 3, 6, 3, .15, '#eeeef2', 4],
  ];
  for (const [x,y,z,w,h,color,intensity] of strips) {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    light.position.set(x,y,z);light.lookAt(0,0,0);room.add(light);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, .035, .1, 30);
  scene.environment = target.texture;
  pmrem.dispose();
  room.traverse(obj => { obj.geometry?.dispose(); obj.material?.dispose(); });
  cleanups.push(() => target.dispose());
}

function createSculpture() {
  sculpture = new THREE.Group();
  ringMaterial = new THREE.MeshPhysicalMaterial({
    color: '#b2bdc7', metalness: 1, roughness: .2,
    envMapIntensity: 2.5, clearcoat: 1, clearcoatRoughness: .12,
    iridescence: .7, iridescenceIOR: 1.3, iridescenceThicknessRange: [100, 370],
  });
  // Keep the chrome's studio reflections legible on low-power WebGL devices.
  ringMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vLocalPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalPosition = position;');
    shader.fragmentShader = 'varying vec3 vLocalPosition;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float angle = atan(vLocalPosition.y, vLocalPosition.x);
      float cyanBand = exp(-pow((angle + 2.25) / .48, 2.));
      float blueBand = exp(-pow((angle - 2.03) / .42, 2.));
      float silverBand = exp(-pow((angle - .8) / .7, 2.));
      float facing = abs(dot(normalize(vViewPosition), normal));
      float edge = pow(1. - facing, 3.);
      float reflection = pow(.5 + .5 * sin(facing * 17. + angle * 2.5), 14.);
      vec3 chrome = vec3(.022, .027, .031) + vec3(.08, .11, .13) * edge;
      chrome += vec3(.01, .75, .85) * cyanBand * (.16 + .9 * reflection + edge * .3);
      chrome += vec3(.035, .10, 1.2) * blueBand * (.12 + .8 * reflection + edge * .6);
      chrome += vec3(.25, .26, .27) * silverBand * (.08 + reflection * .6 + edge * .3);
      gl_FragColor.rgb += chrome;
    `);
  };
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.025, .049, 18, 180), ringMaterial);
  ring.scale.x = .94;
  sculpture.add(ring);
  const darkMaterial = ringMaterial.clone();darkMaterial.color.set('#40494e');darkMaterial.roughness = .29;
  const ribbonMaterial = darkMaterial.clone();
  ribbonMaterial.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vRibbonPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRibbonPosition = position;');
    shader.fragmentShader = 'varying vec3 vRibbonPosition;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
      float highlight = exp(-pow((vRibbonPosition.y + 3.2) / .95, 2.));
      float reflection = pow(.5 + .5 * sin(normal.z * 11. + normal.x * 2.), 12.);
      gl_FragColor.rgb += vec3(.005, .006, .007) + vec3(.045, .052, .052)*edge + vec3(.7, .74, .72)*highlight*reflection;
    `);
  };
  const inset = new THREE.Mesh(new THREE.TorusGeometry(1.024, .012, 8, 160), darkMaterial);
  inset.position.z = .051;inset.scale.x = .94;sculpture.add(inset);

  // An extruded, hollow monogram rather than a flat image.
  const a = new THREE.Shape();
  a.moveTo(.39,-.47);a.lineTo(.39,.30);a.quadraticCurveTo(.39,.47,.23,.47);
  a.lineTo(-.17,.47);a.lineTo(-.48,.13);a.quadraticCurveTo(-.69,-.10,-.44,-.34);
  a.lineTo(-.24,-.51);a.quadraticCurveTo(-.03,-.66,.20,-.41);a.lineTo(.20,-.48);a.closePath();
  const hole = new THREE.Path();
  hole.moveTo(.20,.29);hole.lineTo(-.09,.29);hole.lineTo(-.34,.01);
  hole.quadraticCurveTo(-.45,-.11,-.31,-.25);hole.lineTo(-.15,-.39);
  hole.quadraticCurveTo(-.04,-.48,.08,-.32);hole.lineTo(.20,-.17);hole.closePath();
  a.holes.push(hole);
  const glyphGeometry = new THREE.ExtrudeGeometry(a, { depth: .075, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: .012, bevelThickness: .012, curveSegments: 24 });
  glyphGeometry.center();
  const glyph = new THREE.Mesh(glyphGeometry, ringMaterial);
  glyph.position.set(.03,-.01,0);glyph.scale.setScalar(.91);sculpture.add(glyph);

  // The paired continuous ribbons cross beneath the circular emblem.
  for (let strand = 0; strand < 2; strand++) {
    const points = [];
    for(let i = 0; i <= 160; i++) {
      const t = i / 160;
      const x = Math.cos(t * Math.PI * 1.42) * .96 * (strand ? -1 : 1);
      const y = -.12 - t * 9.2;
      const z = Math.sin(t * Math.PI * 1.42) * .26 * (strand ? -1 : 1) - .08;
      points.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const ribbon = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, .019, 6, false), ribbonMaterial);
    ribbon.userData.ribbon = true;sculpture.add(ribbon);
    const second = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, .006, 5, false), darkMaterial);
    second.position.x = strand ? -.027 : .027;second.userData.ribbon=true;sculpture.add(second);
  }
  sculpture.rotation.set(.03, -.17, -.045);
  scene.add(sculpture);
}

function seededRandom(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function createParticles() {
  const random = seededRandom(8412);
  const count = width < 768 ? 2600 : 4200;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const palette = ['#666c34', '#8d8a43', '#6b7751', '#a8a460', '#3e5549', '#a3a37b', '#d2c997'].map(c => new THREE.Color(c));
  for(let i = 0; i < count; i++) {
    const y = -random() * 7.5 + .1;
    const spread = .3 + Math.max(.3, -y) * .31;
    const side = random() > .5 ? 1 : -1;
    positions[i*3] = side * (.8 + random() * spread) + (random() - .5) * 1.5;
    positions[i*3+1] = y;
    positions[i*3+2] = (random() - .5) * 5;
    const color = palette[Math.floor(random() * palette.length)].clone().multiplyScalar(.5 + random() * 1.5);
    color.toArray(colors, i*3);
    sizes[i] = 1.1 + Math.pow(random(), 3) * 7;
    phases[i] = random() * Math.PI * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: {value: 0}, uPixelRatio: {value: Math.min(devicePixelRatio, 1.75)} },
    vertexShader: `attribute vec3 color; attribute float aSize; attribute float aPhase;
      varying vec3 vColor; varying float vFade; uniform float uTime; uniform float uPixelRatio;
      void main(){ vec3 p=position; p.x+=sin(uTime*.15+aPhase+p.y*.4)*.1;
        p.y+=sin(uTime*.12+aPhase)*.12; p.z+=cos(uTime*.12+aPhase)*.12;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(aSize*(10./-mv.z)*uPixelRatio, .5, 8.*uPixelRatio);
        vColor=color; vFade=clamp(1.-abs(p.z)*.2,.15,1.); }`,
    fragmentShader: `varying vec3 vColor; varying float vFade;
      void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p); if(r>1.) discard;
        float shade=.24+.76*max(0.,dot(normalize(vec3(p,sqrt(max(0.,1.-r*r)))),normalize(vec3(-.6,.8,1.))));
        float edge=smoothstep(1.,.55,r); gl_FragColor=vec4(vColor*shade,edge*vFade*.85); }`,
  });
  particles = new THREE.Points(geometry, material);scene.add(particles);

  const dustPositions = new Float32Array(180 * 3);
  for(let i = 0; i < 180; i++) { dustPositions[i*3]=(random()-.5)*18;dustPositions[i*3+1]=(random()-.5)*12;dustPositions[i*3+2]=-random()*6; }
  const dustGeometry = new THREE.BufferGeometry();dustGeometry.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
  dust=new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:'#809289',size:.015,transparent:true,opacity:.2,depthWrite:false}));scene.add(dust);
}

function resize() {
  width = innerWidth;height = innerHeight;
  if(!renderer)return;
  const mobile = width < 768;
  const viewHeight = mobile ? 12.1 : 9.45;
  camera.aspect = width/height;
  camera.position.z = viewHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  camera.updateProjectionMatrix();renderer.setSize(width,height);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  sculpture?.children.forEach(child=>{if(child.userData.ribbon)child.scale.y=mobile?5.4/9.2:1;});
  if(reducedMotion && scene)renderer.render(scene,camera);
}

function animate() {
  if(!isVisible) return;
  const t = reducedMotion ? 0 : clock.getElapsedTime();
  smoothPointer.lerp(pointer, .025);
  scrollValue += (scrollTarget - scrollValue)*.035;
  sculpture.rotation.y = -.17 + smoothPointer.x*.17 + Math.sin(t*.15)*.055;
  sculpture.rotation.x = .03 + smoothPointer.y*.07;
  sculpture.rotation.z = -.045 + Math.sin(t*.1)*.025;
  sculpture.position.y = scrollValue * .95 + Math.sin(t*.3)*.016;
  particles.material.uniforms.uTime.value = t;
  particles.position.y = scrollValue * .3;
  particles.rotation.y = Math.sin(t*.07)*.02;
  dust.rotation.z = t * .0007;
  camera.position.x = smoothPointer.x * .07;
  camera.position.y = -smoothPointer.y * .04;
  renderer.render(scene,camera);
  if(!reducedMotion) renderer.setAnimationLoop(animate);
}

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor('#0b1114');
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .85;
  mount.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, width/height, .1, 60);
  makeEnvironment();createSculpture();createParticles();resize();animate();
  document.documentElement.dataset.scene = 'ready';
} catch (error) {
  console.warn('3D is unavailable; displaying the still composition.', error);
  const fallback=document.querySelector('#fallback');fallback.classList.remove('hidden');fallback.classList.add('flex');
  document.documentElement.dataset.scene='fallback';
}
requestAnimationFrame(() => { loader.style.opacity = '0'; setTimeout(() => loader.remove(), 1100); });

addEventListener('resize', resize, {passive:true});
addEventListener('pointermove', e => {
  if(reducedMotion)return;
  pointer.set((e.clientX/width-.5)*2,(e.clientY/height-.5)*2);
}, {passive:true});
document.addEventListener('visibilitychange', () => {
  isVisible = !document.hidden;
  if(renderer)renderer.setAnimationLoop(isVisible && !reducedMotion ? animate : null);
});

let previousFocus = null;
const buttons = {work:document.querySelector('#work-button'),contact:document.querySelector('#contact-button')};
function openPanel(name) {
  if(currentPanel===name) { closePanel();return; }
  if(!currentPanel)previousFocus=document.activeElement;
  for(const key of Object.keys(buttons)) {
    const active=key===name;const panel=document.querySelector(`#${key}-panel`);
    panel.classList.toggle('open',active);panel.inert=!active;
    buttons[key].setAttribute('aria-expanded',String(active));
  }
  currentPanel=name;
  document.querySelector('#scroll-cue').style.opacity='0';
  document.querySelector(`#${name}-panel .close-panel`).focus({preventScroll:true});
  history.replaceState(null,'',`#${name}`);
}
function closePanel() {
  for(const key of Object.keys(buttons)) {
    const panel=document.querySelector(`#${key}-panel`);panel.classList.remove('open');panel.inert=true;
    buttons[key].setAttribute('aria-expanded','false');
  }
  currentPanel=null;scrollTarget=0;
  document.querySelector('#scroll-cue').style.opacity='';
  history.replaceState(null,'',location.pathname+location.search);
  previousFocus?.focus({preventScroll:true});
}
buttons.work.addEventListener('click',()=>openPanel('work'));
buttons.contact.addEventListener('click',()=>openPanel('contact'));
document.querySelectorAll('.close-panel').forEach(button=>button.addEventListener('click',closePanel));
document.querySelector('#scroll-cue').addEventListener('click',()=>openPanel('work'));
addEventListener('keydown',e=>{
  if(e.key==='Escape')closePanel();
  if(!currentPanel && ['PageDown','ArrowDown',' '].includes(e.key) && e.target===document.body){e.preventDefault();openPanel('work');}
});
let wheelAccum=0,wheelReset;
addEventListener('wheel',e=>{
  if(currentPanel)return;
  wheelAccum+=e.deltaY;scrollTarget=THREE.MathUtils.clamp(wheelAccum/700,0,1.5);
  clearTimeout(wheelReset);wheelReset=setTimeout(()=>{wheelAccum=0;scrollTarget=0;},1000);
  if(wheelAccum>200){wheelAccum=0;openPanel('work');}
},{passive:true});
let touchY=0;
addEventListener('touchstart',e=>{touchY=e.touches[0].clientY;},{passive:true});
addEventListener('touchend',e=>{if(!currentPanel && touchY-e.changedTouches[0].clientY>70)openPanel('work');},{passive:true});
if(['#work','#contact'].includes(location.hash))openPanel(location.hash.slice(1));

addEventListener('pagehide',()=>{
  renderer?.setAnimationLoop(null);
  scene?.traverse(obj=>{obj.geometry?.dispose();if(obj.material){for(const m of Array.isArray(obj.material)?obj.material:[obj.material])m.dispose();}});
  cleanups.forEach(fn=>fn());renderer?.dispose();
},{once:true});
