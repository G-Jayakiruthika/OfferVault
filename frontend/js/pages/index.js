/**
 * @fileoverview Home page: navigation toggle, theme init, scroll reveal and the lazy three.js hero scene.
 * Classic script loaded after the shared modules (state, auth, ui, api …).
 */
'use strict';

/** SHA-384 Subresource Integrity hash of three.js r128 from cdnjs. */
const THREE_SRI = 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu';

/* ── Init ── */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else { init(); }

function init() {
  window.OfferVaultAccessibility?.applyStoredPreferences?.();
  initNavToggle();
  initTheme();
  initScrollReveal();
  initThreeJS();

  /* Redirect logged-in users to their dashboard */
  const session = window.OfferVaultAuth?.getSession?.();
  if (session) {
    const map = {
      candidate: 'candidate/dashboard.html',
      hr: 'hr/dashboard.html',
      company: 'company/dashboard.html',
      admin: 'admin/dashboard.html',
    };
    const target = map[session.role];
    if (target) window.location.href = target;
  }
}

/* ── Mobile Nav Toggle ── */
function initNavToggle() {
  const btn  = document.getElementById('nav-toggle');
  const menu = document.getElementById('nav-menu');
  btn.addEventListener('click', () => {
    const expanded = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!expanded));
    menu.classList.toggle('navbar__menu--open', !expanded);
  });
}

/* ── Theme ── */
function initTheme() {
}

/* ── Scroll Reveal ── */
function initScrollReveal() {
  if (!('IntersectionObserver' in window)) return;
  const els = document.querySelectorAll('[data-reveal]');
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const delay = (entry.target.dataset.stagger || 0) * 80;
        setTimeout(() => entry.target.classList.add('revealed'), delay);
        obs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  els.forEach(el => obs.observe(el));
}

/* ── Three.js — 3D Shield Octahedron ── */
function initThreeJS() {
  if (document.documentElement.getAttribute('data-reduce-motion') === 'true') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.innerWidth < 900) return; // 3D crystal is hidden on small screens — skip the download
  if (typeof THREE === 'undefined') {
    if (initThreeJS._loading) return;
    initThreeJS._loading = true;
    const start = () => {
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      sc.async = true;
      sc.crossOrigin = 'anonymous';
      sc.integrity = THREE_SRI; // Subresource Integrity: refuse a tampered CDN file
      sc.referrerPolicy = 'no-referrer';
      sc.onload = initThreeJS;
      document.body.appendChild(sc);
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2500 }); else setTimeout(start, 1200);
    return;
  }

  const canvas = document.getElementById('three-canvas');
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight);

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
  camera.position.z = 4;

  /* Octahedron — shield metaphor */
  const geo  = new THREE.OctahedronGeometry(0.85, 0);
  const mat  = new THREE.MeshStandardMaterial({
    color      : 0xff4fa3,
    metalness  : 0.6,
    roughness  : 0.3,
    wireframe  : false,
    transparent: true,
    opacity    : 0.55,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(1.35);
  scene.add(mesh);

  /* Wireframe overlay */
  const wireMat  = new THREE.MeshBasicMaterial({ color: 0xff4fa3, wireframe: true, transparent: true, opacity: 0.2 });
  const wireMesh = new THREE.Mesh(geo, wireMat);
  wireMesh.scale.setScalar(1.38);
  scene.add(wireMesh);

  /* Orbital ring */
  const ringGeo = new THREE.TorusGeometry(1.4, 0.015, 8, 80);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5 });
  const ring    = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 3;
  scene.add(ring);

  /* Particles */
  const pCount  = 120;
  const pGeo    = new THREE.BufferGeometry();
  const pPositions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount * 3; i++) {
    pPositions[i] = (Math.random() - 0.5) * 10;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const pMat  = new THREE.PointsMaterial({ color: 0xff4fa3, size: 0.025, transparent: true, opacity: 0.5 });
  const stars = new THREE.Points(pGeo, pMat);
  scene.add(stars);

  /* Lighting */
  const ambient = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambient);
  const point = new THREE.PointLight(0xff4fa3, 2, 10);
  point.position.set(2, 2, 2);
  scene.add(point);
  const point2 = new THREE.PointLight(0x22d3ee, 1.5, 10);
  point2.position.set(-2, -2, 2);
  scene.add(point2);

  /* Animate */
  let frame = 0;
  function animate() {
    requestAnimationFrame(animate);
    frame++;
    const t = frame * 0.008;
    mesh.rotation.x = t * 0.4;
    mesh.rotation.y = t * 0.7;
    wireMesh.rotation.x = mesh.rotation.x;
    wireMesh.rotation.y = mesh.rotation.y;
    ring.rotation.z = t * 0.3;
    stars.rotation.y = t * 0.03;
    renderer.render(scene, camera);
  }
  animate();

  /* Resize */
  const ro = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  ro.observe(canvas);
}
