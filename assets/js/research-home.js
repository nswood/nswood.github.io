(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const numberFormat = new Intl.NumberFormat('en-US');

  async function readHubData(url) {
    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 5000);
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw new Error('Hugging Face request failed');
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  function isDownloadCount(value) {
    return Number.isSafeInteger(value) && value >= 0;
  }

  function prepareMetricText(element) {
    const value = element.textContent.trim();
    const visual = document.createElement('span');
    const readable = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    readable.className = 'rh-metric-readable';
    visual.textContent = value;
    readable.textContent = value;
    element.replaceChildren(visual, readable);
    return { visual, readable, animating: false };
  }

  function randomCharacter(character) {
    let alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (/\d/.test(character)) alphabet = '0123456789';
    else if (character === character.toLowerCase()) alphabet = alphabet.toLowerCase();
    return alphabet[Math.floor(Math.random() * alphabet.length)];
  }

  function animateMetricText(text, start) {
    const duration = 1650;
    const characters = /[a-z0-9]/gi;
    text.visual.textContent = text.readable.textContent.replace(characters, '·');
    text.animating = true;
    let lastTick = -1;

    function advance(now) {
      const value = text.readable.textContent;
      const elapsed = now - start;
      if (elapsed >= duration || prefersReducedMotion.matches) {
        text.visual.textContent = value;
        text.animating = false;
        return;
      }

      const tick = Math.floor(elapsed / 55);
      if (elapsed >= 0 && tick !== lastTick) {
        const count = value.match(characters)?.length ?? 0;
        const settled = Math.floor(elapsed / duration * count);
        let index = 0;
        text.visual.textContent = value.replace(characters, character =>
          index++ < settled ? character : randomCharacter(character)
        );
        lastTick = tick;
      }
      requestAnimationFrame(advance);
    }
    requestAnimationFrame(advance);
  }

  async function connectDatasetMetrics(container) {
    const metrics = container.querySelector('.rh-metrics');
    const counters = [...metrics.children].map(group => {
      const number = group.querySelector('dd');
      return {
        label: prepareMetricText(group.querySelector('dt')),
        number: prepareMetricText(number),
        downloadKey: number.dataset.downloads
      };
    });

    if (!prefersReducedMotion.matches) {
      const threshold = 0.35;
      const observer = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < threshold || prefersReducedMotion.matches) return;
        observer.disconnect();
        const start = performance.now();
        counters.forEach((counter, index) => {
          const revealAt = start + index * 375;
          animateMetricText(counter.number, revealAt);
          animateMetricText(counter.label, revealAt);
        });
      }, { threshold });
      observer.observe(metrics);
    }

    try {
      const downloads = await readHubData(container.dataset.datasetApi);
      const liveCounters = counters.filter(counter => counter.downloadKey);
      const values = liveCounters.map(counter => downloads[counter.downloadKey]);
      if (!values.every(isDownloadCount)) return;

      liveCounters.forEach((counter, index) => {
        const value = numberFormat.format(values[index]);
        const number = counter.number;
        number.readable.textContent = value;
        if (!number.animating) number.visual.textContent = value;
      });
      container.querySelector('[data-download-note]').hidden = true;
    } catch {
      // Keep the dated snapshot when the live request is unavailable.
    }
  }

  async function connectModelDownloads(container) {
    try {
      const ids = JSON.parse(container.dataset.modelIds);
      const models = await readHubData(container.dataset.modelDownloads);
      const counts = ids.map(id => models.find(model => model.id === id)?.downloads);
      if (!counts.every(isDownloadCount)) return;

      const total = counts.reduce((sum, count) => sum + count, 0);
      if (!isDownloadCount(total)) return;
      container.querySelector('[data-model-total]').textContent = numberFormat.format(total);
      container.querySelector('[data-model-download-note]').hidden = true;
    } catch {
      // Keep the dated total if either model count is unavailable.
    }
  }

  function trainingChart(panel) {
    const run = JSON.parse(panel.querySelector('script[type="application/json"]').textContent);
    const svg = panel.querySelector('svg');
    const grid = svg.querySelector('.rh-training-gridlines');
    const ticks = svg.querySelector('.rh-training-ticks');
    const curve = svg.querySelector('.rh-training-curve');
    const whiskers = svg.querySelector('.rh-training-whiskers');
    const checkpoints = svg.querySelector('.rh-training-checkpoints');
    const marker = svg.querySelector('.rh-training-marker');
    const createSvg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const last = run.points.length - 1;
    const lastStep = run.points[last][0];
    const startError = Number(panel.dataset.startError);
    const endError = Number(panel.dataset.endError);
    const dots = run.points.slice(0, run.illustrative ? 1 : run.points.length).map(() => {
      const dot = createSvg('circle');
      dot.setAttribute('r', 2.5);
      checkpoints.append(dot);
      return dot;
    });
    let position = 0;
    let x;
    let y;

    function placeDot(dot, step, score) {
      dot.setAttribute('cx', x(step));
      dot.setAttribute('cy', y(score));
    }

    function whiskerPath(step, score, error) {
      const center = x(step);
      const upper = y(score + error);
      const lower = y(score - error);
      return `M${center} ${upper} V${lower} M${center - 3} ${upper} h6 M${center - 3} ${lower} h6`;
    }

    function draw() {
      if (!x) return;
      const index = Math.floor(position);
      const fraction = position - index;
      const [checkpoint, accuracy] = run.points[index];
      const [nextCheckpoint, nextAccuracy] = run.points[Math.min(index + 1, last)];
      const step = checkpoint + (nextCheckpoint - checkpoint) * fraction;
      const score = accuracy + (nextAccuracy - accuracy) * fraction;
      const points = run.points.slice(0, index + 1).map(([step, score]) => `${x(step)} ${y(score)}`);
      curve.setAttribute('d', `M${points.join(' L')} L${x(step)} ${y(score)}`);

      const startWhisker = whiskerPath(...run.points[0], startError);
      const endWhisker = position === last ? whiskerPath(lastStep, score, endError) : '';
      whiskers.setAttribute('d', `${startWhisker} ${endWhisker}`);
      for (const [pointIndex, dot] of dots.entries()) {
        dot.toggleAttribute('hidden', run.illustrative ? position === 0 : pointIndex > index);
      }
      placeDot(marker, step, score);
    }

    function addTick(label, left, top, anchor) {
      const tick = createSvg('text');
      tick.setAttribute('x', left);
      tick.setAttribute('y', top);
      tick.setAttribute('text-anchor', anchor);
      tick.setAttribute('dominant-baseline', 'central');
      tick.textContent = label;
      ticks.append(tick);
      return tick;
    }

    function layout() {
      const { width, height } = svg.getBoundingClientRect();
      if (!width || !height) return;
      const axisWidth = parseFloat(getComputedStyle(panel).getPropertyValue('--rh-training-axis-width'));
      const left = axisWidth + 4;
      const right = width - 20;
      const top = 12;
      const plotHeight = height - top - 27;
      x = value => left + (right - left) * value / lastStep;
      y = value => top + plotHeight * (60 - value) / 30;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

      ticks.replaceChildren();
      const accuracyTicks = [30, 40, 50, 60];
      grid.setAttribute('d', accuracyTicks.map(value => `M${left} ${y(value)} H${right}`).join(' '));
      if (axisWidth > 0) {
        for (const value of accuracyTicks) addTick(`${value}%`, left - 5, y(value), 'end');
      }

      const lastLabel = `${numberFormat.format(lastStep)} ${run.unit.toLowerCase()}s`;
      const lastTick = addTick(lastLabel, width - 1, height - 11, 'end');
      const lastLabelLeft = width - 1 - lastTick.getComputedTextLength();
      for (let value = 0; value + run.tick / 2 < lastStep; value += run.tick) {
        const tick = addTick(numberFormat.format(value), x(value), height - 11, 'middle');
        if (x(value) + tick.getComputedTextLength() / 2 + 8 > lastLabelLeft) {
          tick.remove();
          break;
        }
      }
      for (const [index, dot] of dots.entries()) placeDot(dot, ...run.points[index]);
      draw();
    }

    svg.removeAttribute('hidden');
    layout();
    new ResizeObserver(layout).observe(svg);
    return progress => {
      position = progress * last;
      draw();
    };
  }

  function benchmarkBars(figure) {
    const maximum = Number(figure.dataset.scoreBars);
    const bars = [...figure.querySelectorAll('[data-score]')].map(column => ({
      column,
      label: column.querySelector('.rh-bar-value'),
      base: Number(column.closest('[data-base-score]').dataset.baseScore),
      final: Number(column.dataset.score)
    })).filter(bar => bar.base !== bar.final);
    return progress => {
      figure.classList.toggle('rh-bars-animating', progress < 1);
      for (const { column, label, base, final } of bars) {
        const change = final - base;
        const score = base + change * progress;
        // Keep the final score label for the same frame as the curve endpoints.
        const tenths = Math.round(change * 10);
        const displayScore = progress === 1 ? final : base + Math.trunc(tenths * progress) / 10;
        column.style.setProperty('--score-height', `${score / maximum * 100}%`);
        const text = displayScore.toFixed(1);
        if (label.textContent !== text) label.textContent = text;
      }
    };
  }

  function connectQftCharts(container) {
    const trainingPanels = [...container.querySelectorAll('[data-training-chart]')];
    const renderCharts = [
      ...trainingPanels.map(trainingChart),
      ...Array.from(container.querySelectorAll('[data-score-bars]'), benchmarkBars)
    ].filter(Boolean);
    if (!renderCharts.length) return;

    const replay = container.querySelector('[data-replay-charts]');
    const duration = 5200;
    let frame = 0;

    function draw(progress) {
      for (const render of renderCharts) render(progress);
    }

    function play() {
      enterView.disconnect();
      cancelAnimationFrame(frame);
      if (prefersReducedMotion.matches) {
        draw(1);
        return;
      }
      draw(0);
      const start = performance.now();
      function advance(now) {
        const progress = Math.min(Math.max((now - start) / duration, 0), 1);
        draw(progress);
        if (progress < 1) frame = requestAnimationFrame(advance);
      }
      frame = requestAnimationFrame(advance);
    }

    const threshold = 0.92;
    const enterView = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.intersectionRatio >= threshold)) play();
    }, { threshold, rootMargin: '0px 0px -32px 0px' });

    replay.hidden = prefersReducedMotion.matches;
    replay.addEventListener('click', play);
    prefersReducedMotion.addEventListener('change', event => {
      replay.hidden = event.matches;
      if (event.matches) play();
    });

    draw(prefersReducedMotion.matches ? 1 : 0);
    if (!prefersReducedMotion.matches) enterView.observe(trainingPanels[0] ?? container);
  }

  function connectQuarkBenchmarks(container) {
    const plot = container.querySelector('.rh-score-plot');
    const replay = container.querySelector('[data-replay-bars]');
    const drawFrontier = hleFrontier(container.querySelector('[data-hle-chart]'));
    const bars = [...plot.querySelectorAll('.rh-score-series.rh-score-primary')].map(series => {
      const fill = series.querySelector('.rh-score-fill');
      return {
        fill,
        label: series.querySelector('[data-score-value]'),
        base: parseFloat(fill.style.getPropertyValue('--baseline')),
        final: parseFloat(fill.style.getPropertyValue('--score'))
      };
    });
    const threshold = 0.55;
    const duration = 3600;
    let frame = 0;

    function draw(progress) {
      for (const { fill, label, base, final } of bars) {
        const score = base + (final - base) * progress;
        fill.style.width = `${score}%`;
        const text = `${score.toFixed(1)}%`;
        if (label.textContent !== text) label.textContent = text;
      }
      drawFrontier(progress);
    }

    function play() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (prefersReducedMotion.matches) {
        draw(1);
        return;
      }
      draw(0);
      const start = performance.now();
      function advance(now) {
        const progress = Math.min(Math.max((now - start) / duration, 0), 1);
        const eased = progress * progress * (3 - 2 * progress);
        draw(eased);
        if (progress < 1) frame = requestAnimationFrame(advance);
      }
      frame = requestAnimationFrame(advance);
    }

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.intersectionRatio >= threshold)) play();
    }, { threshold });

    draw(prefersReducedMotion.matches ? 1 : 0);
    if (!prefersReducedMotion.matches) observer.observe(plot);
    replay.hidden = prefersReducedMotion.matches;
    replay.addEventListener('click', play);
    prefersReducedMotion.addEventListener('change', event => {
      replay.hidden = event.matches;
      if (event.matches) play();
    });
  }

  function hleFrontier(chart) {
    const start = Math.log10(6);
    const limit = Number(chart.dataset.maxParameters);
    const span = Math.log10(limit) - start;
    const maximum = Number(chart.dataset.hleChart);
    const x = size => (Math.log10(size) - start) / span * 100;
    const y = accuracy => accuracy / maximum * 100;
    for (const element of chart.querySelectorAll('[data-parameters]')) {
      element.style.setProperty('--hle-x', `${x(Number(element.dataset.parameters))}%`);
    }

    const models = [...chart.querySelectorAll('.rh-hle-point:not(.rh-hle-base)')].map(element => {
      const size = Number(element.dataset.parameters);
      const segment = document.createElement('span');
      segment.style.left = `${x(size)}%`;
      return { element, segment, size, accuracy: Number(element.dataset.accuracy) };
    });
    const quark = models.find(model => model.element.classList.contains('rh-hle-featured'));
    const label = quark?.element.querySelector('[data-hle-score]');
    const basePoint = chart.querySelector('.rh-hle-base');
    const base = Number(basePoint.dataset.accuracy);
    const final = quark?.accuracy;
    const line = chart.querySelector('.rh-hle-frontier');
    line.replaceChildren(...models.map(model => model.segment));
    line.hidden = models.length === 0;
    chart.dataset.hleReady = '';
    // Leave a pixel between the 22px logo and the 6px base dot before revealing the base.
    const baseRevealGap = 15 / chart.querySelector('.rh-hle-plot').clientHeight * maximum;

    return progress => {
      if (quark) {
        quark.accuracy = base + (final - base) * progress;
        quark.element.style.setProperty('--hle-y', `${y(quark.accuracy)}%`);
        basePoint.toggleAttribute('hidden', progress < 1 && Math.abs(quark.accuracy - base) < baseRevealGap);
        const text = `${quark.accuracy.toFixed(1)}%`;
        if (label.textContent !== text) label.textContent = text;
      }

      // Quark joins the frontier only once it beats the smaller models.
      models.sort((a, b) => a.size - b.size || b.accuracy - a.accuracy);
      const frontier = [];
      for (const model of models) {
        const previous = frontier[frontier.length - 1];
        const efficient = !previous || (model.size > previous.size && model.accuracy > previous.accuracy);
        model.element.classList.toggle('rh-hle-efficient', efficient);
        model.element.classList.toggle('rh-hle-frontier-start', efficient && !previous);
        model.segment.toggleAttribute('hidden', !efficient);
        if (efficient) frontier.push(model);
      }
      for (const [index, model] of frontier.entries()) {
        const next = frontier[index + 1];
        model.segment.style.bottom = `${y(model.accuracy)}%`;
        model.segment.style.width = `${x(next?.size ?? limit) - x(model.size)}%`;
        model.segment.style.height = `${y((next ?? model).accuracy - model.accuracy)}%`;
        model.segment.style.borderRightWidth = next ? '' : '0';
      }
    };
  }

  const dataset = document.querySelector('[data-dataset-api]');
  if (dataset) connectDatasetMetrics(dataset);
  const modelDownloads = document.querySelector('[data-model-downloads]');
  if (modelDownloads) connectModelDownloads(modelDownloads);
  const qftCharts = document.querySelector('[data-qft-charts]');
  if (qftCharts) connectQftCharts(qftCharts);
  const quarkBenchmarks = document.querySelector('[data-quark-benchmarks]');
  if (quarkBenchmarks) connectQuarkBenchmarks(quarkBenchmarks);
})();
