/**
 * Real-Time Refractive Liquid Glass Optical Engine
 * Generates a squircle Snell's-law bevel displacement map on an offscreen canvas
 * and wires an inline SVG filter with RGB chromatic dispersion along curved edges.
 */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createDisplacementDataUrl(size = 256, radiusRatio = 0.19, bevelRatio = 0.14) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;

    const half = size / 2;
    const r = size * radiusRatio;
    const bevel = size * bevelRatio;
    const inner = half - r;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const px = x + 0.5 - half;
        const py = y + 0.5 - half;

        const ax = Math.abs(px);
        const ay = Math.abs(py);

        // Signed distance to rounded rectangle bezel
        const dx = Math.max(ax - inner, 0);
        const dy = Math.max(ay - inner, 0);
        const distOutside = Math.hypot(dx, dy) - r;
        const distInside = -distOutside; // positive inside shape

        let nx = 0;
        let ny = 0;

        if (distInside >= 0 && distInside < bevel) {
          // Curved optical meniscus profile (strong refraction at edge, easing inward)
          const t = 1 - distInside / bevel; // 1 at rim -> 0 at flat interior
          const strength = Math.pow(t, 1.85);

          // Outward surface normal
          let gx = 0;
          let gy = 0;
          if (dx > 0 || dy > 0) {
            const len = Math.hypot(dx, dy) || 1;
            gx = (dx / len) * Math.sign(px);
            gy = (dy / len) * Math.sign(py);
          } else if (ax - inner > ay - inner) {
            gx = Math.sign(px);
          } else {
            gy = Math.sign(py);
          }

          nx = gx * strength;
          ny = gy * strength;
        }

        // Subtle convex lens bulge in the center (very gentle magnification)
        const radial = Math.hypot(px / half, py / half);
        if (radial < 1) {
          const lens = 0.08 * (1 - radial);
          nx += (px / half) * lens;
          ny += (py / half) * lens;
        }

        const idx = (y * size + x) * 4;
        data[idx] = Math.round(128 + Math.max(-1, Math.min(1, nx)) * 127);     // R = X displacement
        data[idx + 1] = Math.round(128 + Math.max(-1, Math.min(1, ny)) * 127); // G = Y displacement
        data[idx + 2] = 128;                                                   // B neutral
        data[idx + 3] = 255;                                                   // A opaque
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function makeSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function buildRefractionFilter(id, mapUrl, scale, dispersion) {
    const filter = makeSvgEl('filter', {
      id,
      x: '-8%',
      y: '-8%',
      width: '116%',
      height: '116%',
      'color-interpolation-filters': 'sRGB'
    });

    // Displacement map image stretched to element bounds
    filter.appendChild(makeSvgEl('feImage', {
      href: mapUrl,
      result: 'dispMap',
      preserveAspectRatio: 'none',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%'
    }));

    // Subtle crystal blur for optical smoothness
    filter.appendChild(makeSvgEl('feGaussianBlur', {
      in: 'SourceGraphic',
      stdDeviation: '1.2',
      result: 'softSrc'
    }));

    // Red channel refraction (+dispersion)
    filter.appendChild(makeSvgEl('feDisplacementMap', {
      in: 'softSrc',
      in2: 'dispMap',
      scale: scale + dispersion,
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      result: 'dispR'
    }));
    filter.appendChild(makeSvgEl('feColorMatrix', {
      in: 'dispR',
      type: 'matrix',
      values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
      result: 'redCh'
    }));

    // Green channel refraction (baseline)
    filter.appendChild(makeSvgEl('feDisplacementMap', {
      in: 'softSrc',
      in2: 'dispMap',
      scale: scale,
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      result: 'dispG'
    }));
    filter.appendChild(makeSvgEl('feColorMatrix', {
      in: 'dispG',
      type: 'matrix',
      values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
      result: 'greenCh'
    }));

    // Blue channel refraction (-dispersion)
    filter.appendChild(makeSvgEl('feDisplacementMap', {
      in: 'softSrc',
      in2: 'dispMap',
      scale: scale - dispersion,
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      result: 'dispB'
    }));
    filter.appendChild(makeSvgEl('feColorMatrix', {
      in: 'dispB',
      type: 'matrix',
      values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
      result: 'blueCh'
    }));

    // Recombine RGB chromatic split
    filter.appendChild(makeSvgEl('feBlend', {
      in: 'redCh',
      in2: 'greenCh',
      mode: 'screen',
      result: 'rg'
    }));
    filter.appendChild(makeSvgEl('feBlend', {
      in: 'rg',
      in2: 'blueCh',
      mode: 'screen',
      result: 'rgb'
    }));

    // Slight optical saturation boost
    filter.appendChild(makeSvgEl('feColorMatrix', {
      in: 'rgb',
      type: 'saturate',
      values: '1.35',
      result: 'final'
    }));

    return filter;
  }

  function installLiquidGlassFilters() {
    if (document.getElementById('liquid-glass-svg-defs')) return;

    const svg = makeSvgEl('svg', {
      id: 'liquid-glass-svg-defs',
      width: '0',
      height: '0',
      style: 'position:fixed;left:-9999px;top:-9999px;pointer-events:none;',
      'aria-hidden': 'true'
    });
    const defs = makeSvgEl('defs');

    // Panel / card displacement map
    const panelMap = createDisplacementDataUrl(256, 0.16, 0.15);
    defs.appendChild(buildRefractionFilter('liquid-refract-panel', panelMap, 26, 4.5));

    // Circular lens displacement map (stronger optical curvature!)
    const lensMap = createDisplacementDataUrl(256, 0.49, 0.24);
    defs.appendChild(buildRefractionFilter('liquid-refract-lens', lensMap, 34, 6));

    // Pill displacement map
    const pillMap = createDisplacementDataUrl(192, 0.44, 0.22);
    defs.appendChild(buildRefractionFilter('liquid-refract-pill', pillMap, 18, 3.5));

    svg.appendChild(defs);
    document.body.appendChild(svg);
  }

  // Interactive specular pointer glare (responds to touch/mouse tilt over glass)
  function bindInteractiveSpecular() {
    let rafId = null;
    function updatePointer(clientX, clientY) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        document.querySelectorAll('.refract-glass').forEach((card) => {
          const rect = card.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = ((clientX - rect.left) / rect.width) * 100;
          const y = ((clientY - rect.top) / rect.height) * 100;
          card.style.setProperty('--gx', `${Math.max(0, Math.min(100, x))}%`);
          card.style.setProperty('--gy', `${Math.max(0, Math.min(100, y))}%`);
        });
      });
    }

    document.addEventListener('pointermove', (e) => {
      updatePointer(e.clientX, e.clientY);
    }, { passive: true });
  }

  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        installLiquidGlassFilters();
        bindInteractiveSpecular();
      });
    } else {
      installLiquidGlassFilters();
      bindInteractiveSpecular();
    }
  }

  global.LiquidGlassEngine = { init, installLiquidGlassFilters };
  init();
})(window);
