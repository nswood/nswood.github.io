function createSweepSvg(tag, attributes = {}, text = '') {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text) element.textContent = text;
  return element;
}

function sweepPolyline(points) {
  return points.map(([x, y]) => x.toFixed(2) + ',' + y.toFixed(2)).join(' ');
}

function sweepProjection(points, axes) {
  const bounds = [0, 1, 2].map(axis => {
    const values = points.map(point => point[axis]);
    return [Math.floor(Math.min(...values)), Math.ceil(Math.max(...values))];
  });
  const [[xmin, xmax], [ymin, ymax], [floor, ceiling]] = bounds;
  const yaw = -0.62;
  const pitch = 0.47;
  const rotate = ([x, y, z]) => [
    x * Math.cos(yaw) - y * Math.sin(yaw),
    -z * Math.cos(pitch) + (x * Math.sin(yaw) + y * Math.cos(yaw)) * Math.sin(pitch),
  ];
  const footprint = [[xmin, ymin], [xmin, ymax], [xmax, ymin], [xmax, ymax]];
  const projected = [...points, ...footprint.map(([x, y]) => [x, y, floor]), [0, 0, ceiling]].map(rotate);
  const xs = projected.map(([x]) => x);
  const ys = projected.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min(330 / (maxX - minX), 216 / (maxY - minY));

  function project(point) {
    const [x, y] = rotate(point);
    return [200 + (x - (minX + maxX) / 2) * scale, 137 + (y - (minY + maxY) / 2) * scale];
  }

  function drawLine(p, q, className) {
    const [x1, y1] = project(p), [x2, y2] = project(q);
    axes.append(createSweepSvg('line', { x1, y1, x2, y2, class: className }));
  }

  for (let x = xmin; x <= xmax; x++) drawLine([x, ymin, floor], [x, ymax, floor], 'grid');
  for (let y = ymin; y <= ymax; y++) drawLine([xmin, y, floor], [xmax, y, floor], 'grid');
  [[xmax, 0, floor], [0, ymax, floor], [0, 0, ceiling]].forEach((endpoint, index) => {
    drawLine([0, 0, floor], endpoint, 'benchmark-axes');
    const [x, y] = project(endpoint);
    axes.append(createSweepSvg('text', { x: x + 5, y: y - 4 }, 'xyz'[index]));
  });
  return project;
}

function sweepArrivals(durations) {
  let elapsed = 0;
  return [0, ...durations.map(duration => (elapsed += duration))];
}

function sweepCompletedTick(arrivals, elapsed) {
  let low = 0;
  let high = arrivals.length - 1;
  while (low < high) {
    const tick = Math.ceil((low + high) / 2);
    if (arrivals[tick] <= elapsed) low = tick;
    else high = tick - 1;
  }
  return low;
}

function preparePerformanceFigures({ author, submissions, desiredPath }) {
  const element = id => document.getElementById(id);
  const figure = element('solver-benchmark');
  const guides = element('benchmark-path-guides');
  const paths = element('benchmark-sweep-paths');
  const clock = element('benchmark-clock');
  const slider = element('benchmark-time');
  const play = element('benchmark-play');
  const cursor = element('benchmark-timing-cursor');
  const timingAxes = element('benchmark-timing-axes');
  const progressPaths = element('benchmark-progress-paths');
  const timingList = element('benchmark-timing-list');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const milliseconds = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const time = ns => milliseconds.format(ns / 1e6) + ' ms';
  const authorRun = { ...author, label: 'ElastiQP', style: 'sweep-author' };
  const runs = [authorRun, ...submissions.map(run => ({ ...run, label: 'DeepSeek ' + run.id, style: 'sweep-deepseek' }))];
  const ticks = author.durationsNs.length;
  const project = sweepProjection([...desiredPath, ...runs.flatMap(run => run.path)], element('benchmark-axes'));
  element('benchmark-desired').setAttribute('points', sweepPolyline(desiredPath.map(project)));
  for (const run of runs) {
    run.projected = run.path.map(project);
    run.arrivals = sweepArrivals(run.durationsNs);
    run.total = run.arrivals[ticks];
  }
  const limit = Math.max(...runs.map(run => run.total));
  const nearZero = 100000;
  const logLimit = Math.log1p(limit / nearZero);
  const timeFraction = ns => Math.log1p(ns / nearZero) / logLimit;
  const timeX = ns => 48 + 330 * timeFraction(ns);
  const tickY = tick => 146 - 134 * tick / ticks;
  const playbackDuration = 9200;
  let fraction = 1;
  let animation;
  let replayObserver;

  for (const tick of [0, 48, 96, 144, ticks]) {
    const y = tickY(tick);
    timingAxes.append(
      createSweepSvg('line', { x1: 48, x2: 378, y1: y, y2: y, class: 'grid' }),
      createSweepSvg('text', { x: 40, y: y + 4, 'text-anchor': 'end' }, String(tick)),
    );
  }
  for (const ns of [0, 1e5, 1e6, 1e7, 1e8, limit]) {
    const x = timeX(ns);
    const label = ns === limit ? Math.round(ns / 1e6) : ns / 1e6;
    timingAxes.append(
      createSweepSvg('line', { x1: x, x2: x, y1: 12, y2: 146, class: 'grid' }),
      createSweepSvg('text', { x, y: 166, 'text-anchor': 'middle' }, format.format(label)),
    );
  }

  const drawOrder = [...runs.slice(1), authorRun];
  for (const run of drawOrder) {
    const name = createSweepSvg('title', {}, run.label);
    const guide = createSweepSvg('polyline', { class: 'curve ' + run.style, points: sweepPolyline(run.projected) });
    guides.append(guide);
    run.trail = createSweepSvg('polyline', { class: 'curve ' + run.style });
    run.positionMarker = createSweepSvg('circle', { class: run.style + '-point', r: run === authorRun ? 4 : 2.6 });
    run.trail.append(name);
    paths.append(run.trail);

    const steps = [[timeX(0), tickY(0)]];
    for (let tick = 1; tick < run.arrivals.length; tick++) {
      const x = timeX(run.arrivals[tick]);
      steps.push([x, tickY(tick - 1)], [x, tickY(tick)]);
    }
    const timing = createSweepSvg('polyline', { class: 'curve ' + run.style, points: sweepPolyline(steps) });
    timing.append(createSweepSvg('title', {}, run.label + ' · ' + time(run.total)));
    run.timingMarker = createSweepSvg('circle', { class: run.style + '-point', r: run === authorRun ? 3.4 : 2.2 });
    progressPaths.append(timing);
  }
  // Several solvers follow the same path. Keep each current position above the trails.
  paths.append(...drawOrder.map(run => run.positionMarker));
  progressPaths.append(...drawOrder.map(run => run.timingMarker));

  function addTimingPlot(run) {
    const panel = document.createElement('figure');
    const caption = document.createElement('figcaption');
    const name = document.createElement('strong');
    const total = document.createElement('span');
    name.textContent = run.label;
    total.textContent = time(run.total) + ' total';
    caption.append(name, total);
    const chart = createSweepSvg('svg', { viewBox: '0 0 250 86', class: 'chart', role: 'img',
      'aria-label': run.label + ' solve time for each of 192 ticks in microseconds on a logarithmic scale' });
    const solveY = ns => 64 - 14 * Math.log10(ns / 1000);
    for (const us of [1, 10, 100, 1000, 10000]) {
      const y = solveY(us * 1000);
      chart.append(
        createSweepSvg('line', { x1: 43, x2: 230, y1: y, y2: y, class: 'grid' }),
        createSweepSvg('text', { x: 38, y: y + 3, 'text-anchor': 'end' }, format.format(us)),
      );
    }
    const values = run.durationsNs.map((ns, index) => [43 + 187 * index / (ticks - 1), solveY(ns)]);
    chart.append(
      createSweepSvg('polyline', { class: 'curve ' + run.style, points: sweepPolyline(values) }),
      createSweepSvg('text', { x: 43, y: 81, 'text-anchor': 'middle' }, '1'),
      createSweepSvg('text', { x: 230, y: 81, 'text-anchor': 'middle' }, String(ticks)),
    );
    panel.append(caption, chart);
    timingList.append(panel);
  }

  for (const run of runs) {
    addTimingPlot(run);
  }

  function renderTime(position) {
    fraction = position;
    const elapsed = position >= 1 ? limit : nearZero * Math.expm1(position * logLimit);
    slider.value = Math.round(position * Number(slider.max));
    clock.value = time(elapsed);
    slider.setAttribute('aria-valuetext', time(elapsed) + ' cumulative solve time');
    cursor.setAttribute('x1', timeX(elapsed));
    cursor.setAttribute('x2', timeX(elapsed));

    for (const run of runs) {
      const tick = sweepCompletedTick(run.arrivals, elapsed);
      if (run.tick !== tick) {
        run.tick = tick;
        run.trail.setAttribute('points', sweepPolyline(run.projected.slice(0, tick + 1)));
        const [x, y] = run.projected[tick];
        run.positionMarker.setAttribute('cx', x);
        run.positionMarker.setAttribute('cy', y);
      }
      run.timingMarker.setAttribute('cx', timeX(Math.min(elapsed, run.total)));
      run.timingMarker.setAttribute('cy', tickY(tick));
    }
  }

  function stopPlayback() {
    cancelAnimationFrame(animation);
    animation = undefined;
    play.textContent = fraction > 0 && fraction < 1 ? 'Resume' : 'Replay';
  }

  slider.addEventListener('input', () => {
    replayObserver?.disconnect();
    renderTime(Number(slider.value) / Number(slider.max));
    stopPlayback();
  });

  play.addEventListener('click', () => {
    replayObserver?.disconnect();
    if (animation !== undefined) {
      stopPlayback();
      return;
    }
    if (fraction === 1) renderTime(0);
    const startFraction = fraction;
    const startTime = performance.now();
    play.textContent = 'Pause';

    function advance(now) {
      const progress = startFraction + Math.max(0, now - startTime) / playbackDuration;
      renderTime(Math.min(progress, 1));
      if (progress >= 1) stopPlayback();
      else animation = requestAnimationFrame(advance);
    }

    animation = requestAnimationFrame(advance);
  });

  function syncMotionPreference() {
    stopPlayback();
    play.hidden = reducedMotion.matches;
    if (reducedMotion.matches) replayObserver?.disconnect();
  }

  renderTime(reducedMotion.matches ? timeFraction(authorRun.total) : 1);
  figure.hidden = false;
  element('benchmark-individual').hidden = false;
  reducedMotion.addEventListener('change', syncMotionPreference);
  syncMotionPreference();

  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    replayObserver = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.45)) {
        play.click();
      }
    }, { threshold: 0.45 });
    replayObserver.observe(figure.querySelector('.benchmark-map'));
  }
}

if (typeof qpPerformanceData !== 'undefined') preparePerformanceFigures(qpPerformanceData);
