const stationPositions = [
  {
    x: 29,
    y: 46,
    color: '#a7a9ff',
  },
  {
    x: 63,
    y: 28,
    color: '#6fd5fb',
  },
  {
    x: 71,
    y: 67,
    color: '#82e7bf',
  },
];

const routes = [
  [
    [[-6, 67], [9, 69], [15, 47], [29, 46]],
    [[29, 46], [43, 45], [45, 28], [63, 28]],
    [[63, 28], [80, 27], [87, 30], [105, 8]],
  ],
  [
    [[-6, 28], [7, 28], [12, 75], [36, 75]],
    [[36, 75], [49, 74], [55, 63], [71, 67]],
    [[71, 67], [87, 71], [89, 62], [107, 59]],
  ],
  [
    [[29, 46], [36, 51], [49, 67], [71, 67]],
    [[71, 67], [76, 51], [63, 46], [63, 28]],
  ],
];

const serviceRoutes = [
  [[-3, 8], [19, 8], [24, 17], [39, 17]],
  [[39, 17], [55, 17], [50, 2], [63, -5]],
  [[21, -3], [32, 11], [20, 27], [29, 46]],
  [[29, 46], [22, 64], [28, 84], [19, 105]],
  [[28, 86], [46, 80], [51, 103], [68, 104]],
  [[82, 104], [78, 87], [76, 79], [71, 67]],
  [[82, 67], [86, 42], [92, 44], [103, 44]],
  [[63, 28], [70, 19], [67, 8], [79, -7]],
  [[45, 31], [35, 22], [28, 26], [14, 23]],
  [[49, 65], [49, 86], [56, 89], [67, 91]],
  [[-4, 92], [11, 87], [22, 91], [30, 83]],
];

const mapElement = document.querySelector('.project-map');

if (mapElement) {
  let cleanupMap;
  const mapSettings = { motion: null };
  const refreshMap = () => {
    cleanupMap?.();
    cleanupMap = initializeMap(mapElement, mapSettings);
  };
  document.addEventListener('portfolio:projects-ready', refreshMap);
  refreshMap();
}

function initializeMap(map, settings) {
  const nodes = Array.from(map.querySelectorAll('[data-map-node]')).slice(0, stationPositions.length);
  const canvas = map.querySelector('#map-canvas');
  const motionButton = map.querySelector('#motion-toggle');

  if (!nodes.length) {
    if (canvas) canvas.width = canvas.width;
    if (motionButton) motionButton.hidden = true;
    return;
  }

  const controller = new AbortController();
  const listenerOptions = { signal: controller.signal };
  const stations = stationPositions.slice(0, nodes.length);
  const title = map.querySelector('#map-title');
  const summary = map.querySelector('#map-summary');
  const link = map.querySelector('#map-link');
  const motionLabel = motionButton?.querySelector('.motion-label');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const drawing = canvas && createDrawing(canvas, stations);
  let activeStation = stations[0];
  let motion = settings.motion ?? !motionPreference.matches;
  let visible = true;
  let frame = 0;
  let resizeObserver;
  let intersectionObserver;

  function drawFrame(time) {
    frame = 0;
    drawing?.render(activeStation, motion ? time : 0);

    if (drawing && motion && visible && !document.hidden) {
      frame = window.requestAnimationFrame(drawFrame);
    }
  }

  function refresh() {
    if (controller.signal.aborted) return;
    window.cancelAnimationFrame(frame);
    drawFrame(window.performance.now());
  }

  function resize() {
    drawing?.resize();
    refresh();
  }

  function selectStation(index) {
    const button = nodes[index];
    activeStation = stations[index];

    for (const [nodeIndex, node] of nodes.entries()) {
      node.setAttribute('aria-pressed', String(nodeIndex === index));
    }

    if (title) title.textContent = button.dataset.title || button.textContent.trim();
    if (summary) summary.textContent = button.dataset.summary || '';
    if (link) link.href = button.getAttribute('href') || `#${button.dataset.mapNode}`;
    refresh();
  }

  function setMotion(enabled) {
    motion = enabled;
    motionButton?.setAttribute('aria-pressed', String(motion));
    if (motionLabel) motionLabel.textContent = motion ? 'Turn motion off' : 'Turn motion on';
    refresh();
  }

  for (const [index, button] of nodes.entries()) {
    const { x, y, color } = stations[index];
    button.setAttribute('role', 'button');
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    button.style.setProperty('--pin-color', color);

    button.addEventListener('click', (event) => {
      event.preventDefault();
      selectStation(index);
    }, listenerOptions);
    button.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === ' ') {
        event.preventDefault();
        selectStation(index);
        return;
      }

      const offsets = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      const offset = offsets[event.key];
      if (!offset) return;

      event.preventDefault();
      const next = (index + offset + nodes.length) % nodes.length;
      selectStation(next);
      nodes[next].focus();
    }, listenerOptions);
  }

  if (drawing && motionButton) {
    motionButton.hidden = false;
    motionButton.setAttribute('aria-label', 'Map motion');
    motionButton.addEventListener('click', () => {
      settings.motion = !motion;
      setMotion(settings.motion);
    }, listenerOptions);
  }
  motionPreference.addEventListener('change', (event) => {
    settings.motion = null;
    setMotion(!event.matches);
  }, listenerOptions);
  document.addEventListener('visibilitychange', refresh, listenerOptions);

  if (drawing && 'ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
  } else if (drawing) {
    window.addEventListener('resize', resize, listenerOptions);
  }

  if (drawing && 'IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    intersectionObserver.observe(canvas);
  }

  resize();
  selectStation(0);
  setMotion(motion);

  return () => {
    controller.abort();
    window.cancelAnimationFrame(frame);
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
  };
}

function createDrawing(canvas, stations) {
  const context = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const backdrop = layer.getContext('2d');
  if (!context || !backdrop) return null;

  let width = 0;
  let height = 0;
  let scale = 1;

  const x = (percent) => percent * width / 100;
  const y = (percent) => percent * height / 100;

  function drawRoute(target, segments, color, thickness) {
    target.beginPath();
    target.moveTo(x(segments[0][0][0]), y(segments[0][0][1]));

    for (const [, a, b, end] of segments) {
      target.bezierCurveTo(x(a[0]), y(a[1]), x(b[0]), y(b[1]), x(end[0]), y(end[1]));
    }

    target.strokeStyle = color;
    target.lineWidth = thickness;
    target.stroke();
  }

  function drawContours(centerX, centerY, radiusX, radiusY, color, rotation) {
    for (let line = 0; line < 8; line += 1) {
      const radius = 0.24 + line * 0.145;
      backdrop.beginPath();

      for (let step = 0; step <= 48; step += 1) {
        const angle = step * Math.PI / 24;
        const ripple = 1 + 0.16 * Math.sin(angle * 3 + line * 0.29)
          + 0.08 * Math.cos(angle * 5 + rotation);
        const a = Math.cos(angle) * radiusX * radius * ripple;
        const b = Math.sin(angle) * radiusY * radius * ripple;
        const pointX = x(centerX + a * Math.cos(rotation) - b * Math.sin(rotation));
        const pointY = y(centerY + a * Math.sin(rotation) + b * Math.cos(rotation));

        if (step === 0) backdrop.moveTo(pointX, pointY);
        else backdrop.lineTo(pointX, pointY);
      }

      backdrop.closePath();
      backdrop.strokeStyle = color;
      backdrop.lineWidth = 0.75;
      backdrop.stroke();
    }
  }

  function drawBackdrop() {
    backdrop.setTransform(scale, 0, 0, scale, 0, 0);
    const base = backdrop.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, '#111e34');
    base.addColorStop(0.55, '#0c172a');
    base.addColorStop(1, '#0a1422');
    backdrop.fillStyle = base;
    backdrop.fillRect(0, 0, width, height);

    const spacing = 18;
    for (let column = 0; column <= width / spacing; column += 1) {
      for (let row = 0; row <= height / spacing; row += 1) {
        const major = column % 4 === 0 && row % 4 === 0;
        backdrop.fillStyle = major ? '#6986b75a' : '#6986b72a';
        backdrop.fillRect(column * spacing + 8, row * spacing + 8, major ? 1.8 : 1, major ? 1.8 : 1);
      }
    }

    drawContours(14, 13, 18, 11, '#90a6de2e', 0.48);
    drawContours(86, 25, 14, 9, '#90a6de26', -0.16);
    drawContours(16, 84, 19, 8, '#869bca30', -0.32);
    drawContours(85, 92, 19, 12, '#7caeac24', 0.31);

    backdrop.setLineDash([3, 5]);
    for (const route of serviceRoutes) drawRoute(backdrop, [route], '#7895c769', 0.85);
    backdrop.setLineDash([]);

    for (const route of routes) drawRoute(backdrop, route, '#172f50', 8);
    for (const route of routes) drawRoute(backdrop, route, '#3b537e', 1.15);
    drawRoute(backdrop, routes[2], '#7d89cb', 1);

    for (const [pointX, pointY] of [[39, 17], [36, 75], [16, 54], [49, 65], [82, 67], [67, 91]]) {
      backdrop.beginPath();
      backdrop.arc(x(pointX), y(pointY), 2, 0, Math.PI * 2);
      backdrop.fillStyle = '#7c9ed0';
      backdrop.fill();
    }

    const vignette = backdrop.createRadialGradient(width * 0.52, height * 0.46, height * 0.31,
      width * 0.52, height * 0.46, Math.max(height, width) * 0.65);
    vignette.addColorStop(0, '#070f1b00');
    vignette.addColorStop(1, '#070f1ba6');
    backdrop.fillStyle = vignette;
    backdrop.fillRect(0, 0, width, height);
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    scale = Math.min(window.devicePixelRatio || 1, 2);
    if (!width || !height) return;

    canvas.width = layer.width = Math.round(width * scale);
    canvas.height = layer.height = Math.round(height * scale);
    drawBackdrop();
  }

  function drawStation(station, selected) {
    const pointX = x(station.x);
    const pointY = y(station.y);
    const radius = selected ? 42 : 23;
    const glow = context.createRadialGradient(pointX, pointY, 0, pointX, pointY, radius);
    glow.addColorStop(0, `${station.color}${selected ? '77' : '42'}`);
    glow.addColorStop(1, `${station.color}00`);
    context.fillStyle = glow;
    context.fillRect(pointX - radius, pointY - radius, radius * 2, radius * 2);

    context.beginPath();
    context.arc(pointX, pointY, selected ? 24 : 17, 0, Math.PI * 2);
    context.strokeStyle = `${station.color}${selected ? '92' : '4f'}`;
    context.lineWidth = 1;
    context.stroke();

    if (selected) {
      context.beginPath();
      context.arc(pointX, pointY, 30, 0, Math.PI * 2);
      context.setLineDash([1, 4]);
      context.strokeStyle = `${station.color}7a`;
      context.stroke();
      context.setLineDash([]);
    }

    context.beginPath();
    context.arc(pointX, pointY, 4, 0, Math.PI * 2);
    context.fillStyle = station.color;
    context.fill();
  }

  function drawSignal(route, progress, color) {
    const segmentPosition = progress * route.length;
    const segment = route[Math.floor(segmentPosition)];
    const t = segmentPosition % 1;
    const remaining = 1 - t;
    const weights = [remaining ** 3, 3 * remaining ** 2 * t, 3 * remaining * t ** 2, t ** 3];
    const pointX = x(segment.reduce((sum, point, index) => sum + point[0] * weights[index], 0));
    const pointY = y(segment.reduce((sum, point, index) => sum + point[1] * weights[index], 0));

    context.beginPath();
    context.arc(pointX, pointY, 2.5, 0, Math.PI * 2);
    context.shadowBlur = 8;
    context.shadowColor = color;
    context.fillStyle = color;
    context.fill();
    context.shadowBlur = 0;
  }

  function render(activeStation, time) {
    if (!width || !height) return;

    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.drawImage(layer, 0, 0, width, height);

    for (const station of stations) drawStation(station, station === activeStation);

    if (time) {
      drawSignal(routes[0], (time % 13800) / 13800, '#b0b6ff');
      drawSignal(routes[1], ((time + 5070) % 18100) / 18100, '#82d9e7');
    }
  }

  return { resize, render };
}
