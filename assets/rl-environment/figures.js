const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

const citation = document.getElementById('post-citation');
const postUrl = document.querySelector('link[rel="canonical"]')?.href ||
  (location.hostname === 'nswood.github.io' && location.origin + location.pathname);
if (postUrl) {
  const link = document.createElement('a');
  link.href = postUrl;
  link.textContent = postUrl;
  citation.querySelector('p').append(' ', link);
  const bibtex = citation.querySelector('code');
  bibtex.textContent = bibtex.textContent.replace('\n}', ',\n  url = {' + postUrl + '}\n}');
}

citation.querySelectorAll('[data-copy]').forEach(button => {
  const source = document.getElementById(button.dataset.copy);
  const status = document.getElementById('citation-status');
  const label = button.textContent;
  let reset;
  button.addEventListener('click', async () => {
    clearTimeout(reset);
    button.textContent = label;
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(source.textContent.trim());
    } catch {
      // Keep the text selected for manual copying if clipboard access is blocked.
      const details = source.closest('details');
      const wasOpen = details?.open;
      if (details) details.open = true;
      const selection = window.getSelection();
      selection.selectAllChildren(source);
      if (!document.execCommand?.('copy')) {
        status.textContent = 'Text selected. Use your device’s Copy command.';
        return;
      }
      selection.removeAllRanges();
      if (details) details.open = wasOpen;
    }
    button.textContent = 'Copied!';
    reset = setTimeout(() => { button.textContent = label; }, 1800);
  });
});

function prepareTrajectoryData() {
  const figure = document.querySelector('#trajectory-data');
  const button = figure.querySelector('.replay');
  const route = figure.querySelector('[data-trajectory-route]');
  const robot = figure.querySelector('[data-trajectory-robot]');
  const lens = figure.querySelector('[data-trajectory-lens]');
  const zoom = figure.querySelector('[data-trajectory-zoom]');
  const values = figure.querySelector('[data-trajectory-values]');
  const points = Array.from(route.points).slice(0, 4);
  const travelDuration = 1200;
  const zoomDuration = 650;
  const duration = 2450;
  let animationFrame;
  let observer;

  function ease(progress) {
    return progress * progress * (3 - 2 * progress);
  }

  function draw(elapsed) {
    const position = Math.min(1, elapsed / travelDuration) * (points.length - 1);
    const index = Math.min(points.length - 2, Math.floor(position));
    const fraction = ease(position - index);
    const from = points[index];
    const to = points[index + 1];
    const x = from.x + (to.x - from.x) * fraction;
    const y = from.y + (to.y - from.y) * fraction;
    robot.setAttribute('transform', `translate(${x} ${y})`);

    const zoomProgress = ease(Math.max(0, Math.min(1, (elapsed - travelDuration) / zoomDuration)));
    lens.setAttribute('opacity', String(zoomProgress));
    zoom.setAttribute('opacity', String(zoomProgress));
    zoom.setAttribute('transform', `translate(88 95) scale(${0.55 + 0.45 * zoomProgress}) translate(-88 -95)`);
    const valuesProgress = ease(Math.max(0, Math.min(1, (elapsed - travelDuration - 300) / 600)));
    values.style.opacity = String(valuesProgress);
  }

  function finish() {
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    draw(duration);
    button.textContent = 'Replay';
  }

  function play() {
    observer?.disconnect();
    if (motion.matches) return;
    button.textContent = 'Stop';
    draw(0);
    let start;
    function advance(now) {
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= duration) finish();
      else {
        draw(elapsed);
        animationFrame = requestAnimationFrame(advance);
      }
    }
    animationFrame = requestAnimationFrame(advance);
  }

  button.addEventListener('click', () => {
    if (animationFrame === undefined) play();
    else finish();
  });
  button.hidden = false;
  if ('IntersectionObserver' in window && !motion.matches && !figure.closest('.export')) {
    observer = new IntersectionObserver(entries => {
      if (!document.hidden && entries.some(entry => entry.intersectionRatio >= 0.65)) play();
    }, { threshold: 0.65 });
    observer.observe(figure);
  }
  motion.addEventListener('change', () => {
    if (motion.matches) {
      observer?.disconnect();
      finish();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && animationFrame !== undefined) finish();
  });
}

prepareTrajectoryData();

const toDegrees = 180 / Math.PI;
const observationPhase = 0.24;
const interpolate = (start, end, fraction) => start + (end - start) * fraction;
const mixState = (from, to, fraction) => from.state.map((value, index) => interpolate(value, to.state[index], fraction));

function solveTrackingStep(current, target, diagonal, limits, minimums = limits.map(limit => -limit)) {
  const linear = current.map((value, index) => diagonal[index] * (value - target[index]));
  const command = linear.map((value, index) => Math.max(minimums[index], Math.min(limits[index], -value / diagonal[index])));
  return { linear, command };
}

function prepareOnlineQP() {
  const figure = document.querySelector('#replay');
  const controls = figure.querySelector('.scene-controls');
  const playButton = controls.querySelector('[data-play]');
  const stepButton = controls.querySelector('[data-step]');
  const targetRoute = figure.querySelector('[data-online-target]');
  const referenceTrail = figure.querySelector('[data-online-reference]');
  const candidateTrail = figure.querySelector('[data-online-candidate]');
  const referenceRobot = figure.querySelector('[data-online-reference-robot]');
  const candidateRobot = figure.querySelector('[data-online-candidate-robot]');
  const gapMarker = figure.querySelector('[data-online-gap-marker]');
  const stepValue = figure.querySelector('[data-online-step]');
  const actionErrorValue = figure.querySelector('[data-online-error]');
  const gapValue = figure.querySelector('[data-online-gap]');
  const scale = 60;
  const limits = [0.4, 0.32];
  const undershoot = 0.04;
  const diagonal = [1, 1];
  const targets = Array.from(targetRoute.points, ({ x, y }) => [(x - 40) / scale, (240 - y) / scale]);
  const project = ([x, y]) => [40 + scale * x, 240 - scale * y];
  const addAction = (state, action) => state.map((value, axis) => value + action[axis]);
  const distance = (a, b) => Math.hypot(...a.map((value, axis) => value - b[axis]));
  const frames = [{ reference: targets[0], candidate: targets[0], actionError: 0, gap: 0 }];

  for (const target of targets.slice(1)) {
    const previous = frames[frames.length - 1];
    const referenceAction = solveTrackingStep(previous.reference, target, diagonal, limits).command;
    const localOptimum = solveTrackingStep(previous.candidate, target, diagonal, limits).command;
    const candidateAction = [Math.max(-limits[0], localOptimum[0] - undershoot), localOptimum[1]];
    const reference = addAction(previous.reference, referenceAction);
    const candidate = addAction(previous.candidate, candidateAction);
    frames.push({ reference, candidate, actionError: distance(candidateAction, localOptimum), gap: distance(candidate, reference) });
  }

  const last = frames.length - 1;
  const stepDuration = 420;
  let current = last;
  let displayedTick;
  let animationFrame;
  let observer;

  function drawRun(key, trail, robot, tick, fraction) {
    const from = frames[tick][key];
    const to = frames[Math.min(last, tick + 1)][key];
    const point = project(from.map((value, axis) => interpolate(value, to[axis], fraction)));
    const path = frames.slice(0, tick + 1).map(frame => project(frame[key]).join(','));
    if (fraction > 0) path.push(point.join(','));
    trail.setAttribute('points', path.join(' '));
    robot.setAttribute('transform', `translate(${point.join(' ')}) scale(1.25)`);
    return point;
  }

  function draw(tick, fraction = 0) {
    current = tick;
    const [referenceX, referenceY] = drawRun('reference', referenceTrail, referenceRobot, tick, fraction);
    const [candidateX, candidateY] = drawRun('candidate', candidateTrail, candidateRobot, tick, fraction);
    const markerY = Math.max(referenceY, candidateY) + 24;
    gapMarker.setAttribute('d', `M${candidateX} ${candidateY + 11}V${markerY}H${referenceX}V${referenceY + 11}`);
    gapMarker.setAttribute('visibility', Math.abs(referenceX - candidateX) >= 5 ? 'visible' : 'hidden');
    if (displayedTick !== tick) {
      displayedTick = tick;
      stepValue.textContent = `${tick} / ${last}`;
      actionErrorValue.textContent = tick ? frames[tick].actionError.toFixed(3) : '—';
      gapValue.textContent = frames[tick].gap.toFixed(3);
    }
  }

  function settle(tick) {
    if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    draw(tick);
    playButton.textContent = tick === last ? 'Replay' : 'Play';
    stepButton.disabled = false;
  }

  function run(from, to) {
    observer?.disconnect();
    if (motion.matches) {
      settle(to);
      return;
    }
    draw(from);
    playButton.textContent = 'Stop';
    stepButton.disabled = true;
    let start;
    function advance(now) {
      start ??= now;
      const elapsed = (now - start) / stepDuration;
      const completed = Math.floor(elapsed);
      if (from + completed >= to) {
        settle(to);
        return;
      }
      const progress = elapsed - completed;
      const fraction = progress * progress * (3 - 2 * progress);
      draw(from + completed, fraction);
      animationFrame = requestAnimationFrame(advance);
    }
    animationFrame = requestAnimationFrame(advance);
  }

  playButton.addEventListener('click', () => {
    if (animationFrame !== undefined) settle(current);
    else run(current === last ? 0 : current, last);
  });
  stepButton.addEventListener('click', () => {
    observer?.disconnect();
    if (current === last) settle(0);
    else run(current, current + 1);
  });
  controls.hidden = false;
  settle(last);
  if ('IntersectionObserver' in window && !motion.matches && !figure.closest('.export')) {
    observer = new IntersectionObserver(entries => {
      if (!document.hidden && entries.some(entry => entry.intersectionRatio >= 0.65)) run(0, last);
    }, { threshold: 0.65 });
    observer.observe(figure);
  }
  motion.addEventListener('change', () => {
    if (motion.matches) {
      observer?.disconnect();
      settle(last);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && animationFrame !== undefined) settle(current);
  });
}

prepareOnlineQP();

function trackingFrames(targets, diagonal, bounds, position) {
  const frames = [{ state: targets[0], point: position(targets[0]) }];
  for (let index = 1; index < targets.length; index++) {
    const target = targets[index];
    const previous = frames[frames.length - 1].state;
    const { limits, minimums, constraint } = bounds(previous, target, index);
    const call = { ...solveTrackingStep(previous, target, diagonal, limits, minimums), constraint };
    const state = previous.map((value, index) => value + call.command[index]);
    frames.push({ state, point: position(state), call });
  }
  return frames;
}

function prepareDrone() {
  const panel = document.querySelector('#drone-panel');
  const body = document.querySelector('#drone-body');
  const arrow = document.querySelector('#drone-command');
  const bird = document.querySelector('#crossing-bird');
  const wing = document.querySelector('#crossing-wing');
  const forecastBird = document.querySelector('#bird-forecast-mark');
  const collisionCue = document.querySelector('#drone-collision');
  const targets = Array.from(document.querySelector('#drone-target').points, ({ x, y }) => [x, -y]);
  const desired = targets.map(([x, height]) => [x, -height]);
  const birdRoute = Array.from(document.querySelector('#bird-path').points, ({ x, y }) => [x, y]);
  const segmentDuration = (targets.length - 1) / (birdRoute.length - 1);
  const horizontalClearance = 42;
  const verticalClearance = 36;

  function birdPosition(time) {
    const segment = Math.min(Math.floor(time / segmentDuration), birdRoute.length - 2);
    const fraction = time / segmentDuration - segment;
    return birdRoute[segment].map((value, axis) => interpolate(value, birdRoute[segment + 1][axis], fraction));
  }

  function bounds([x, height], [nextX], index) {
    const limits = [42, 30];
    const previous = birdPosition(index - 1);
    const sampleTime = index - 1 + observationPhase;
    const sample = birdPosition(sampleTime);
    const velocity = sample.map((value, axis) => (value - previous[axis]) / observationPhase);
    const forecast = time => sample.map((value, axis) => value + (time - sampleTime) * velocity[axis]);
    const nextBird = forecast(index);
    const startGap = x - previous[0];
    const endGap = nextX - nextBird[0];
    const crossing = Math.min(startGap, endGap) <= horizontalClearance && Math.max(startGap, endGap) >= -horizontalClearance;
    const collision = desired.slice(index, index + 2).map((point, offset) => ({ point, bird: forecast(index + offset) }))
      .find(({ point, bird }) => Math.abs(point[0] - bird[0]) < horizontalClearance && Math.abs(point[1] - bird[1]) < 20);
    if (!crossing && !collision) return { limits };
    const uppermostBird = Math.min(crossing ? Math.min(previous[1], nextBird[1]) : Infinity, collision?.bird[1] ?? Infinity);
    const climbMinimum = Math.max(-30, verticalClearance - uppermostBird - height);
    return { limits, minimums: [-42, climbMinimum], constraint: { name: 'Bird clearance', value: `climb ≥ ${Math.round(climbMinimum)}`, collision } };
  }
  const frames = trackingFrames(targets, [1, 1.5], bounds, ([x, height]) => [x, -height]);
  frames.forEach((frame, index) => { frame.observationTime = index; });

  function observe(from, to, fraction) {
    const time = interpolate(from.observationTime, to.observationTime, fraction);
    bird.setAttribute('transform', `translate(${birdPosition(time).join(' ')})`);
    wing.setAttribute('transform', `scale(1 ${0.55 + 0.45 * Math.cos(time * 8 * Math.PI)})`);
  }

  function previewCollision(collision) {
    panel.toggleAttribute('data-collision', Boolean(collision));
    if (!collision) return;
    const [x, y] = collision.point;
    collisionCue.setAttribute('transform', `translate(${x} ${y})`);
    forecastBird.setAttribute('transform', `translate(${collision.bird[0] - x} ${collision.bird[1] - y})`);
  }

  function heading(frame) {
    const [forward, climb] = frame.call?.command ?? [0, 0];
    return Math.atan2(-climb, forward);
  }

  function draw(from, to, fraction) {
    const [x, height] = mixState(from, to, fraction);
    const tilt = interpolate(heading(from), heading(to), fraction) * toDegrees * 0.29;
    body.setAttribute('transform', 'translate(' + x + ' ' + (-height) + ') rotate(' + tilt + ')');
    const angle = heading(to);
    const offset = x > 192 ? -20 : 20;
    arrow.setAttribute('transform', 'translate(' + (x + offset * Math.cos(angle)) + ' ' + (-height + offset * Math.sin(angle)) + ') rotate(' + (angle * toDegrees) + ')');
    return [x, -height];
  }

  return { id: 'drone', name: 'Drone', settings: 'Limits ±42, ±30', dimensions: '2 flight controls', output: 'Forward, climb', units: '', frames, desired, draw, observe, previewCollision };
}

function prepareArm() {
  const links = document.querySelectorAll('[data-arm-link]');
  const joints = document.querySelectorAll('[data-arm-joint]');
  const tool = document.querySelector('#arm-tool');
  const waypoints = Array.from(document.querySelector('#arm-target').points, ({ x, y }) => [x, y]);
  const shoulder = [48, 125];
  const lengths = [48, 49, 26, 16];
  const [upper, forearm, wrist, gripper] = lengths;
  const wristAngles = [29, 24, 18, 12, 16, 23, 28];
  const toolAngles = [68, 66, 62, 58, 62, 67, 70];
  // The clearance envelope gives the highest allowable screen y as the arm passes the clamp.
  const clearance = new Map([[125, 96], [137, 89], [149, 94], [158, 108]]);
  const clearedWaypoints = waypoints.map(([x, y]) => {
    const ceiling = clearance.get(x);
    if (ceiling === undefined) return [x, y];
    const step = solveTrackingStep([0], [y], [1], [ceiling]);
    return [x, step.command[0]];
  });

  // The tool and wrist directions determine the position for the first two links.
  const targets = clearedWaypoints.map(([x, y], index) => {
    const wristAngle = wristAngles[index] / toDegrees;
    const toolAngle = toolAngles[index] / toDegrees;
    const dx = x - shoulder[0] - wrist * Math.cos(wristAngle) - gripper * Math.cos(toolAngle);
    const dy = y - shoulder[1] - wrist * Math.sin(wristAngle) - gripper * Math.sin(toolAngle);
    const elbowCos = (dx * dx + dy * dy - upper ** 2 - forearm ** 2) / (2 * upper * forearm);
    const bend = Math.acos(Math.max(-1, Math.min(1, elbowCos)));
    const angle = Math.atan2(dy, dx) - Math.atan2(forearm * Math.sin(bend), upper + forearm * Math.cos(bend));
    return [angle, bend, wristAngle - angle - bend, toolAngle - wristAngle];
  });

  function geometry(angles) {
    let direction = 0;
    const points = [shoulder];
    angles.forEach((angle, index) => {
      direction += angle;
      const [x, y] = points[index];
      points.push([x + lengths[index] * Math.cos(direction), y + lengths[index] * Math.sin(direction)]);
    });
    return { points, direction };
  }

  const tip = state => geometry(state).points[lengths.length];
  function bounds(from, target, index) {
    const maximum = 34 / toDegrees;
    const nearClamp = tip(from)[0] <= 159 && tip(target)[0] >= 123;
    const wristLimit = nearClamp ? 8 / toDegrees : maximum;
    const lift = waypoints[index][1] - clearedWaypoints[index][1];
    return {
      limits: [maximum, maximum, wristLimit, wristLimit],
      constraint: lift > 0 ? { name: 'Clamp clearance', value: `lift ≥ ${lift}` } : undefined,
    };
  }
  const frames = trackingFrames(targets, [1, 1, 1, 1], bounds, tip);

  function draw(from, to, fraction) {
    const { points, direction } = geometry(mixState(from, to, fraction));
    const end = points[lengths.length];
    joints.forEach((joint, index) => {
      joint.setAttribute('cx', points[index][0]);
      joint.setAttribute('cy', points[index][1]);
    });
    const shaftEnd = [end[0] - 8 * Math.cos(direction), end[1] - 8 * Math.sin(direction)];
    const shaft = [...points.slice(0, lengths.length), shaftEnd].map(point => point.join(',')).join(' ');
    links.forEach(link => link.setAttribute('points', shaft));
    tool.setAttribute('transform', 'translate(' + end.join(' ') + ') rotate(' + direction * toDegrees + ')');
    return end;
  }

  return { id: 'arm', name: 'Arm', settings: 'Joint limits ±34°', dimensions: '4 joint controls', output: 'Shoulder, elbow, wrists', units: '°', frames, desired: waypoints, draw };
}

function prepareHumanoid() {
  const body = document.querySelector('#biped-body');
  const head = document.querySelector('#biped-head');
  const legs = document.querySelectorAll('[data-biped-leg]');
  const arms = document.querySelectorAll('[data-biped-arm]');
  const highlight = document.querySelector('#biped-command');
  const routeY = x => 148 - (x - 20) * 7 / 191;
  const placements = [75, 102, 129, 158, 183, 211];
  const clearances = [11, 13, 10, 14, 11, 12];
  const jointWeights = Array(12).fill(1);
  const jointLimits = Array(12).fill(2.3);
  const dropLimit = 25;
  const thigh = 28;
  const shin = 30;
  const shoulderPoints = [[0, -26], [6, -25]];
  const polar = ([x, y], length, angle) => [x + length * Math.cos(angle), y + length * Math.sin(angle)];
  const direction = (from, to) => Math.atan2(to[1] - from[1], to[0] - from[0]);
  const path = points => points.map((point, index) => (index === 0 ? 'M' : 'L') + point.join(' ')).join(' ');
  function clearanceDrop(feet) {
    const center = (feet[0] + feet[1]) / 2;
    const fraction = Math.max(0, Math.min(1, (center - 63) / 22, (181 - center) / 21));
    return dropLimit * fraction;
  }

  function addMarkers(parent, count) {
    const markers = Array.from({ length: count }, () => {
      const marker = document.createElementNS(parent.namespaceURI, 'circle');
      marker.setAttribute('r', '2.35');
      marker.setAttribute('class', 'joint-marker');
      parent.appendChild(marker);
      return marker;
    });
    return markers;
  }

  function placeMarkers(markers, points) {
    markers.forEach((marker, index) => {
      marker.setAttribute('cx', points[index][0]);
      marker.setAttribute('cy', points[index][1]);
    });
  }

  const legMarkers = addMarkers(document.querySelector('[data-leg-joints]'), 6);
  const bodyMarkers = addMarkers(document.querySelector('[data-body-joints]'), 6);

  function targetGait(feet, swing, lift, hipDrop) {
    const hipX = (feet[0] + feet[1]) / 2;
    const hipY = routeY(hipX) - 60 - lift * 0.12 + hipDrop;
    const hips = [[hipX - 2.8, hipY - 1], [hipX + 2.8, hipY + 1]];
    const stance = (feet[1] - feet[0]) / 70;
    const torso = stance * 0.18 + hipDrop * 0.014;
    const jointAngles = [torso, -torso * 0.7];
    feet.forEach((x, foot) => {
      const hip = hips[foot];
      const ankle = [x, routeY(x) - 11 - (foot === swing ? lift : 0)];
      const dx = ankle[0] - hip[0];
      const dy = ankle[1] - hip[1];
      const distance = Math.hypot(dx, dy);
      const along = (thigh ** 2 - shin ** 2 + distance ** 2) / (2 * distance);
      const bend = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
      const knee = [hip[0] + (along * dx + bend * dy) / distance, hip[1] + (along * dy - bend * dx) / distance];
      const hipAngle = direction(hip, knee);
      const difference = direction(knee, ankle) - hipAngle;
      const kneeAngle = Math.atan2(Math.sin(difference), Math.cos(difference));
      const footAngle = foot === swing ? -lift * 0.016 : 0;
      jointAngles.push(hipAngle, kneeAngle, footAngle - hipAngle - kneeAngle);
    });
    jointAngles.push(1.75 - 1.15 * stance, 0.55 - 0.65 * stance, 1.3 + 1.15 * stance, -0.85 + 0.65 * stance);
    return { hipX, hipY, hips, jointAngles };
  }

  function headPoint({ hipX, hipY }, [torso, neck]) {
    const headX = 5 + 5.5 * Math.cos(neck) + 13 * Math.sin(neck);
    const headY = -33 + 5.5 * Math.sin(neck) - 13 * Math.cos(neck);
    return [hipX + headX * Math.cos(torso) - headY * Math.sin(torso),
      hipY + headX * Math.sin(torso) + headY * Math.cos(torso)];
  }

  const firstFeet = [22, 48];
  const standing = targetGait(firstFeet, -1, 0, 0);
  const frames = [{ feet: firstFeet, hipDrop: 0, joints: standing.jointAngles, point: headPoint(standing, standing.jointAngles) }];
  placements.forEach((placement, index) => {
    const foot = index % 2;
    const previous = frames[index];
    const feet = previous.feet.slice();
    feet[foot] = placement;
    const requiredDrop = clearanceDrop(feet);
    const targetJoints = targetGait(feet, foot, 0, requiredDrop).jointAngles;
    const limits = [58, 14, dropLimit, ...jointLimits];
    const minimums = limits.map(limit => -limit);
    if (requiredDrop > 0) minimums[2] = requiredDrop - previous.hipDrop;
    const call = solveTrackingStep([previous.feet[foot], 0, previous.hipDrop, ...previous.joints],
      [placement, clearances[index], requiredDrop, ...targetJoints], [1, 2, 1.2, ...jointWeights], limits, minimums);
    if (requiredDrop > 0) call.constraint = { name: 'Overhead clearance', value: `drop ≥ ${+requiredDrop.toFixed(1)}` };
    feet[foot] = previous.feet[foot] + call.command[0];
    const hipDrop = previous.hipDrop + call.command[2];
    const joints = previous.joints.map((angle, joint) => angle + call.command[joint + 3]);
    const point = headPoint(targetGait(feet, foot, 0, hipDrop), joints);
    frames.push({ feet, hipDrop, joints, point, call, foot });
  });

  const standingPath = frames.map(frame => {
    const pose = targetGait(frame.feet, -1, 0, 0);
    return headPoint(pose, pose.jointAngles);
  });
  document.querySelector('#biped-target').setAttribute('points', standingPath.map(point => point.join(',')).join(' '));

  function draw(from, to, fraction) {
    const feet = from.feet.map((value, foot) => interpolate(value, to.feet[foot], fraction));
    const lift = (to.call?.command[1] ?? 0) * Math.sin(Math.PI * fraction);
    const plannedDrop = interpolate(from.hipDrop, to.hipDrop, fraction);
    const hipDrop = Math.max(plannedDrop, clearanceDrop(feet));
    const gait = targetGait(feet, to.foot, lift, hipDrop);
    // Resolve intermediate joint targets with the same optimizer while maintaining foot contact.
    const update = solveTrackingStep(from.joints, gait.jointAngles, jointWeights, jointLimits).command;
    const angles = from === to ? from.joints : from.joints.map((angle, index) => angle + update[index]);
    body.setAttribute('transform', 'translate(' + gait.hipX + ' ' + gait.hipY + ') rotate(' + (angles[0] * toDegrees) + ')');
    head.setAttribute('transform', 'rotate(' + (angles[1] * toDegrees) + ' 5 -33)');

    const legPoints = [];
    feet.forEach((x, foot) => {
      const start = 2 + foot * 3;
      const hip = gait.hips[foot];
      const knee = polar(hip, thigh, angles[start]);
      const ankle = polar(knee, shin, angles[start] + angles[start + 1]);
      const toe = polar(ankle, 10, angles[start] + angles[start + 1] + angles[start + 2]);
      legs[foot].setAttribute('d', path([hip, knee, ankle, toe]));
      legPoints.push(hip, knee, ankle);
      if (foot === to.foot) {
        highlight.setAttribute('cx', ankle[0]);
        highlight.setAttribute('cy', ankle[1]);
      }
    });

    const bodyPoints = [[0, 0], [5, -33]];
    shoulderPoints.forEach((shoulder, arm) => {
      const start = 8 + arm * 2;
      const elbow = polar(shoulder, 15, angles[start]);
      const hand = polar(elbow, 12, angles[start] + angles[start + 1]);
      arms[arm].setAttribute('d', path([shoulder, elbow, hand]));
      bodyPoints.push(shoulder, elbow);
    });
    placeMarkers(legMarkers, legPoints);
    placeMarkers(bodyMarkers, bodyPoints);
    return headPoint(gait, angles);
  }

  return { id: 'biped', name: 'Humanoid', settings: '12 joint targets', dimensions: '15 control values', output: 'Stride, lift, hip drop + joints', units: '', frames, desired: standingPath, draw };
}

function prepareRobotPlayback() {
  const grid = document.querySelector('.lead-grid');
  const solver = document.querySelector('#solver-call');
  const source = solver.querySelector('#solver-source');
  const constraintValue = solver.querySelector('#solver-constraint-value');
  const parameter = solver.querySelector('#solver-parameter');
  const controlLabel = solver.querySelector('#control-label');
  const update = solver.querySelector('#control-update');
  const dimensions = solver.querySelector('#solver-dimensions');
  const autoplayButton = document.querySelector('#robot-autoplay');
  const stackedLayout = window.matchMedia('(max-width: 480px)');

  const scenes = [prepareDrone(), prepareArm(), prepareHumanoid()].map(model => {
    const panel = document.getElementById(`${model.id}-panel`);
    const waypoints = panel.querySelector('[data-waypoints]');
    const markers = model.frames.map(({ point }) => {
      const marker = document.createElementNS(waypoints.namespaceURI, 'circle');
      marker.setAttribute('cx', point[0]);
      marker.setAttribute('cy', point[1]);
      marker.setAttribute('r', 2.6);
      return marker;
    });
    waypoints.replaceChildren(...markers);

    const firstDetour = model.frames.findIndex(({ point, call }, index) => {
      const [x, y] = model.desired[index];
      return call?.constraint && Math.hypot(point[0] - x, point[1] - y) >= 4;
    });
    if (firstDetour >= 0) {
      const gap = document.createElementNS(waypoints.namespaceURI, 'line');
      const waypoint = document.createElementNS(waypoints.namespaceURI, 'circle');
      const [x1, y1] = model.desired[firstDetour];
      const [x2, y2] = model.frames[firstDetour].point;
      gap.setAttribute('class', 'detour-gap');
      gap.setAttribute('x1', x1);
      gap.setAttribute('y1', y1);
      gap.setAttribute('x2', x2);
      gap.setAttribute('y2', y2);
      gap.setAttribute('aria-hidden', 'true');
      waypoint.setAttribute('class', 'detour-waypoint');
      waypoint.setAttribute('cx', x2);
      waypoint.setAttribute('cy', y2);
      waypoint.setAttribute('r', 5.5);
      waypoint.setAttribute('aria-hidden', 'true');
      panel.querySelector('.scene').append(gap, waypoint);
    }

    return {
      ...model, panel, markers, firstDetour, current: 0, last: model.frames.length - 1,
      controls: panel.querySelector('.scene-controls'),
      play: panel.querySelector('[data-play]'),
      step: panel.querySelector('[data-step]'),
      progress: panel.querySelector('[data-progress]'),
      trail: panel.querySelector('.scene-trail'),
      constraintLabel: panel.querySelector('.constraint-label'),
    };
  });
  let active = scenes[1];
  let frameId;
  let autoplay = [];
  let autoplayMode;
  const visibility = new Map();

  function setSolverValue(element, text, compact = text, full = text) {
    element.querySelector('.solver-value-full').textContent = text;
    element.querySelector('.solver-value-compact').textContent = compact;
    element.title = full;
  }

  function showCall(scene, index) {
    const call = scene.frames[index].call;
    const constraint = call?.constraint;
    const signed = (value, digits) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(digits)}`;
    source.textContent = scene.name;
    source.title = scene.settings;
    constraintValue.textContent = constraint?.value ?? '';
    constraintValue.title = constraint?.name ?? '';
    scene.constraintLabel.textContent = constraintValue.textContent;
    scene.panel.toggleAttribute('data-constrained', Boolean(constraint));
    scene.previewCollision?.(constraint?.collision);
    controlLabel.textContent = scene.output;
    dimensions.textContent = scene.dimensions;
    if (!call) {
      setSolverValue(parameter, 'q = —');
      setSolverValue(update, '—');
      return;
    }
    const inputs = call.linear.map(value => signed(value, scene.units ? 2 : 1));
    const outputs = call.command.map((value, index) => {
      const angular = scene.units === '°' || (scene.id === 'biped' && index >= 3);
      return angular ? `${signed(value * toDegrees, 0)}°` : signed(value, 0);
    });
    const fullInput = `q = (${inputs.join(', ')})`;
    const fullOutput = outputs.join(', ');
    const input = inputs.length > 4 ? `q = (${inputs.slice(0, 3).join(', ')}, …)` : fullInput;
    const output = outputs.length > 4 ? `${outputs.slice(0, 3).join(', ')} · 12 angles` : fullOutput;
    setSolverValue(parameter, input, `q₁ = ${inputs[0]}`, fullInput);
    setSolverValue(update, output, `${outputs[0]}, …`, fullOutput);
  }

  function markWaypoint(scene, index) {
    scene.current = index;
    scene.completedTrail = scene.frames.slice(0, index + 1).map(frame => frame.point.join(',')).join(' ');
    scene.trail.setAttribute('points', scene.completedTrail);
    scene.markers.forEach((marker, position) => marker.setAttribute('visibility', position <= index ? 'visible' : 'hidden'));
    scene.progress.value = `${index + 1} / ${scene.frames.length}`;
  }

  function drawSettled(scene) {
    const pose = scene.frames[scene.current];
    scene.observe?.(pose, pose, 0);
    scene.draw(pose, pose, 0);
    scene.trail.setAttribute('points', scene.completedTrail);
  }

  function setPlayLabel(scene, label) {
    scene.play.textContent = label;
    scene.play.setAttribute('aria-label', `${label} ${scene.name.toLowerCase()} route`);
  }

  function highlightDetour(scene, highlighted) {
    scene.panel.toggleAttribute('data-detour', highlighted);
    solver.toggleAttribute('data-detour', highlighted);
  }

  function stopPlayback() {
    cancelAnimationFrame(frameId);
    frameId = undefined;
    active.panel.removeAttribute('data-updating');
    active.panel.removeAttribute('data-observing');
    active.panel.removeAttribute('data-running');
    highlightDetour(active, false);
    solver.removeAttribute('data-phase');
    drawSettled(active);
    showCall(active, active.current);
    setPlayLabel(active, active.current === active.last ? 'Replay' : 'Play');
    active.step.disabled = false;
  }

  function selectScene(scene) {
    if (active === scene) return;
    if (frameId !== undefined) stopPlayback();
    active.panel.removeAttribute('data-constrained');
    active.previewCollision?.();
    highlightDetour(active, false);
    active = scene;
    grid.dataset.active = scene.id;
  }

  function run(scene, from, to, manual = false, onComplete) {
    selectScene(scene);
    if (motion.matches) {
      markWaypoint(scene, to);
      stopPlayback();
      highlightDetour(scene, to === scene.firstDetour);
      return;
    }
    setPlayLabel(scene, 'Stop');
    scene.step.disabled = !manual;
    scene.panel.setAttribute('data-running', '');
    markWaypoint(scene, from);
    drawSettled(scene);
    showCall(scene, from);
    highlightDetour(scene, false);
    const stepDuration = 1800;
    const pauseDuration = 750;
    const pauseAt = scene.firstDetour > from && scene.firstDetour <= to ? (scene.firstDetour - from) * stepDuration : Infinity;
    let showingDetour = false;
    let displayedCall = from;
    let startTime;

    function advance(now) {
      startTime ??= now;
      const time = now - startTime;
      if (time >= pauseAt && time < pauseAt + pauseDuration) {
        if (!showingDetour) {
          markWaypoint(scene, scene.firstDetour);
          drawSettled(scene);
          showCall(scene, scene.firstDetour);
          scene.panel.removeAttribute('data-updating');
          scene.panel.removeAttribute('data-observing');
          solver.removeAttribute('data-phase');
          highlightDetour(scene, true);
          displayedCall = scene.firstDetour;
          showingDetour = true;
        }
        if (scene.firstDetour < to) {
          const observed = observationPhase * (time - pauseAt) / pauseDuration;
          scene.observe?.(scene.frames[scene.firstDetour], scene.frames[scene.firstDetour + 1], observed);
        }
        frameId = requestAnimationFrame(advance);
        return;
      }
      if (showingDetour) {
        highlightDetour(scene, false);
        showingDetour = false;
      }
      const held = time >= pauseAt + pauseDuration ? pauseDuration : 0;
      const elapsed = Math.min((time - held) / stepDuration, to - from);
      const completed = Math.floor(elapsed);
      const index = from + completed;

      if (index !== scene.current) markWaypoint(scene, index);
      if (index === to) {
        stopPlayback();
        onComplete?.();
        return;
      }

      const phase = elapsed - completed;
      const current = scene.frames[index];
      const next = scene.frames[index + 1];
      const movingObstacle = Boolean(scene.observe);
      const observing = movingObstacle && phase < observationPhase;
      const sentUntil = movingObstacle ? 0.4 : 0.26;
      const solvedUntil = movingObstacle ? 0.58 : 0.48;
      const motionStarts = solvedUntil + 0.04;
      const travel = Math.min(1, Math.max(0, (phase - motionStarts) / (0.91 - motionStarts)));
      const smoothTravel = travel * travel * (3 - 2 * travel);
      const observed = held && index === scene.firstDetour ? observationPhase : 0;
      scene.observe?.(current, next, interpolate(observed, 1, phase));
      const callIndex = observing ? index : index + 1;
      if (callIndex !== displayedCall) {
        showCall(scene, callIndex);
        displayedCall = callIndex;
      }
      if (observing && solver.dataset.phase !== 'observe') source.textContent = 'Observing';
      solver.dataset.phase = observing ? 'observe' : phase < sentUntil ? 'send' : phase < solvedUntil ? 'solve' : 'apply';
      scene.panel.toggleAttribute('data-observing', observing);
      scene.panel.toggleAttribute('data-updating', phase >= solvedUntil && phase < 0.91);
      const point = scene.draw(current, next, smoothTravel);
      scene.trail.setAttribute('points', `${scene.completedTrail} ${point.join(',')}`);
      frameId = requestAnimationFrame(advance);
    }

    frameId = requestAnimationFrame(advance);
  }

  function playNextVisible() {
    const scene = autoplay[0];
    if (!scene || frameId !== undefined || document.hidden || motion.matches) return;
    const view = stackedLayout.matches ? scene.panel : grid;
    if (autoplayMode === 'manual' ? !visibility.get(scene.panel) : visibility.get(view) !== 1) return;
    autoplayMode ??= 'automatic';
    autoplayButton.textContent = 'Pause all';
    const from = scene.current === scene.last ? 0 : scene.current;
    run(scene, from, scene.last, false, () => {
      autoplay.shift();
      if (autoplay.length) playNextVisible();
      else cancelAutoplay();
    });
  }

  function cancelAutoplay() {
    autoplay = [];
    autoplayMode = undefined;
    autoplayButton.textContent = 'Play all';
  }

  function queueAutoplay(requested = false) {
    autoplay = scenes.slice();
    autoplayMode = requested ? 'manual' : undefined;
    autoplayButton.textContent = requested ? 'Pause all' : 'Play all';
    playNextVisible();
  }

  for (const scene of scenes) {
    scene.play.addEventListener('click', () => {
      cancelAutoplay();
      if (scene === active && frameId !== undefined) stopPlayback();
      else run(scene, 0, scene.last);
    });
    scene.step.addEventListener('click', () => {
      cancelAutoplay();
      if (scene === active && frameId !== undefined) return;
      if (scene.current === scene.last) {
        selectScene(scene);
        markWaypoint(scene, 0);
        stopPlayback();
      } else {
        run(scene, scene.current, scene.current + 1, true);
      }
    });
    scene.controls.hidden = false;
    markWaypoint(scene, scene.current);
    drawSettled(scene);
  }
  showCall(active, active.current);
  autoplayButton.hidden = false;
  autoplayButton.addEventListener('click', () => {
    if (autoplayMode) {
      cancelAutoplay();
      stopPlayback();
    } else {
      if (frameId !== undefined) stopPlayback();
      queueAutoplay(true);
    }
  });
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      visibility.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0);
    });
    if (autoplay.length && frameId !== undefined && !visibility.get(active.panel)) stopPlayback();
    playNextVisible();
  }, { threshold: [0, 1] });
  observer.observe(grid);
  scenes.forEach(scene => observer.observe(scene.panel));
  if (!motion.matches) queueAutoplay();
  motion.addEventListener('change', () => {
    if (motion.matches) {
      cancelAutoplay();
      stopPlayback();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPlayback();
    else playNextVisible();
  });
}

prepareRobotPlayback();
