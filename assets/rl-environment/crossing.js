(() => {
  const template = document.getElementById('crossing-animation-template');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const initialSolveAt = .74;
  const initialReplyAt = 1.32;
  const driveAt = 2.05;
  const stallAt = 4.18;
  const boxedAt = 4.92;
  const trainEntryAt = 5.32;
  const detectAt = 6.63;
  const relayAt = 7.27;
  const solveAt = 8.03;
  const replyAt = 8.86;
  const deliveredAt = 9.54;
  const clearedAt = 10.46;
  const sidewalkEdge = 169;
  const diagramUnitsPerMeter = 10;
  const carHalfLength = 24;
  const carHalfWidth = 12;
  const preferredRearGap = 1;
  const rearPenaltyWeight = 12;
  const roadPenaltyWeight = 4;
  const shared = [
    { at: 0, stage: 'send', inputs: 'Current pose\nDesired route', solver: 'Waiting', command: 'Waiting',
      title: 'Requesting a move.', detail: 'The car sends its position and desired route to the solver.' },
    { at: initialSolveAt, stage: 'solve', inputs: 'Current pose\nDesired route', solver: 'Choosing a move', command: 'Waiting',
      title: 'Solving.', detail: 'The solver finds a valid forward move.' },
    { at: initialReplyAt, stage: 'reply', tone: 'command', inputs: 'Current pose\nDesired route', solver: 'Valid', command: 'Drive forward',
      title: 'Command sent.', detail: 'The solver sends a forward command back to the car.' },
    { at: driveAt, stage: 'drive', tone: 'command', inputs: 'Current pose\nDesired route', solver: 'Valid', command: 'Drive forward',
      title: 'Traffic is flowing.', detail: 'The car follows the moving traffic into the crossing.' },
    { at: stallAt, stage: 'stall', inputs: 'Stopped on tracks', solver: 'Replan requested', command: 'Drive interrupted',
      title: 'Stalled on the tracks.', detail: 'The drive briefly cuts out and the car stops.' },
    { at: boxedAt, stage: 'boxed', inputs: 'On tracks\nCars both sides', solver: 'Replan requested', command: 'Waiting',
      title: 'Boxed in.', detail: 'The cars ahead and behind leave too little room to clear the crossing in either direction.' },
    { at: trainEntryAt + .2, stage: 'train', inputs: 'On tracks\nCars both sides', solver: 'Awaiting update', command: 'Waiting',
      title: 'A train approaches.', detail: 'The train comes into view after the car is boxed in.' },
    { at: detectAt, stage: 'detect', inputs: 'Train detected\nCars both sides', solver: 'Awaiting update', command: 'Waiting',
      title: 'Train detected.', detail: 'Staying put is no longer an option. The car has to clear the tracks.' },
    { at: relayAt, stage: 'relay', inputs: 'On tracks\nTrain + cars', solver: 'Receiving inputs', command: 'Waiting',
      title: 'Sending the new state.', detail: 'The car relays its stopped position, the train, and the traffic to the solver.' },
  ];

  function crossingBeats(elastic) {
    const resolve = {
      at: solveAt, stage: 'resolve', inputs: 'On tracks\nTrain + cars',
      solver: elastic ? 'Elastic QP\nWeight violations' : 'Clear tracks\nRoad only', command: 'Waiting',
      title: 'Re-solving.', detail: elastic
        ? 'The drive is available again. Slack allows the soft limits to give, and each violation adds a weighted penalty.'
        : 'The drive is available again. The solver must clear the tracks while staying on the road.',
    };
    if (elastic) {
      return [...shared, resolve,
        { at: replyAt, stage: 'reply', tone: 'command', inputs: resolve.inputs, solver: 'Elastic solution\nUse road slack', command: 'Steer onto sidewalk',
          title: 'Steering command sent.', detail: 'The move clears the tracks and avoids contact by accepting a road-edge violation.' },
        { at: deliveredAt, stage: 'escape', tone: 'command', inputs: resolve.inputs, solver: 'Elastic solution\nUse road slack', command: 'Steering',
          title: 'Trading one violation for another.', detail: 'The preferred rear gap recovers as the car pulls away. Past the curb, the road penalty grows.' },
        { at: clearedAt, stage: 'clear', tone: 'command', inputs: 'Off the tracks', solver: 'Valid', command: 'Tracks clear',
          title: 'Tracks clear.', detail: 'The hard requirements hold. The car is past the curb, so the road penalty remains.' },
      ];
    }
    return [...shared, resolve,
      { at: replyAt, stage: 'reply', tone: 'invalid', inputs: resolve.inputs, solver: 'INVALID\nInfeasible', command: 'Error status',
        title: 'Invalid solve.', detail: 'Cars block both exits. The solver finds no move that clears the tracks within the road.' },
      { at: deliveredAt, stage: 'stopped', tone: 'invalid', inputs: resolve.inputs, solver: 'INVALID\nInfeasible', command: 'No command',
        title: 'No command returned.', detail: 'The car stays on the tracks as the train closes in.' },
    ];
  }

  function portion(time, start, end) {
    return Math.max(0, Math.min(1, (time - start) / (end - start)));
  }

  function ease(progress) {
    return progress * progress * (3 - 2 * progress);
  }

  function show(node, visible) {
    node.setAttribute('visibility', visible ? 'visible' : 'hidden');
  }

  function setRule(node, label, state = '') {
    if (node.textContent !== label) {
      node.textContent = label;
      node.dataset.state = state;
    }
  }

  function showViolation(row, slack, penalty, amount, weight) {
    const displayedAmount = amount.toFixed(1);
    setRule(slack, displayedAmount + ' m');
    setRule(penalty, (weight * Number(displayedAmount)).toFixed(1));
    row.toggleAttribute('data-violated', Number(displayedAmount) > 0);
  }

  function prepareCrossing(figure) {
    const elastic = figure.dataset.crossing === 'elastic';
    const beats = crossingBeats(elastic);
    const end = elastic ? 13.74 : 10.48;
    const view = figure.querySelector('[data-crossing-view]');
    view.append(template.content.cloneNode(true));
    const parts = Object.fromEntries(Array.from(figure.querySelectorAll('[data-part]'),
      node => [node.dataset.part, node]));
    const statusTitle = document.createElement('strong');
    const statusDetail = document.createTextNode('');
    const escapePath = parts['escape-path'];
    const escapeLength = escapePath.getTotalLength();
    parts.status.append(statusTitle, ' ', statusDetail);
    parts['elastic-cost'].hidden = !elastic;
    parts['rear-weight'].textContent = rearPenaltyWeight;
    parts['road-weight'].textContent = roadPenaltyWeight;
    let elapsed = 0;
    let shownBeat;
    let frame;
    let automatic = false;
    let manualOverride = false;

    function render(time) {
      elapsed = time;
      const beat = beats.findLast(item => item.at <= time);
      if (shownBeat !== beat) {
        shownBeat = beat;
        figure.dataset.stage = beat.stage;
        figure.dataset.tone = beat.tone ?? '';
        parts.inputs.textContent = beat.inputs;
        parts.solver.textContent = beat.solver;
        parts.command.textContent = beat.command;
        statusTitle.textContent = beat.title;
        statusDetail.textContent = beat.detail;
      }

      const travel = ease(portion(time, driveAt, stallAt));
      const escape = elastic ? ease(portion(time, deliveredAt, clearedAt)) : 0;
      const ahead = 130 + 144 * ease(portion(time, .28, boxedAt));
      const behind = -26 + 172 * ease(portion(time, driveAt - .32, boxedAt));
      const trainY = -27 + 25 * (time - trainEntryAt);
      const nose = trainY + 27;
      const labelY = Math.max(18, Math.min(73, trainY + 5));
      const seeingTrain = time >= detectAt && escape === 0;
      const boxedIn = time >= boxedAt;
      const roadPenalty = elastic && time >= solveAt;
      const mustClear = time >= detectAt;
      const cleared = elastic && time >= clearedAt;
      let carX = 63 + 137 * travel;
      let carY = 144;
      let heading = 0;
      if (escape > 0) {
        const distance = escapeLength * escape;
        const point = escapePath.getPointAtLength(distance);
        const before = escapePath.getPointAtLength(Math.max(0, distance - .5));
        const after = escapePath.getPointAtLength(Math.min(escapeLength, distance + .5));
        carX = point.x;
        carY = point.y;
        heading = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
      }
      parts.car.setAttribute('transform', 'translate(' + carX + ' ' + carY + ') rotate(' + heading + ')');
      parts['car-label'].setAttribute('x', carX);
      parts['car-label'].setAttribute('y', Math.min(220, carY + 43));
      if (elastic) {
        const roadSlack = Math.max(0, carY - sidewalkEdge) / diagramUnitsPerMeter;
        const angle = heading * Math.PI / 180;
        const halfLengthAlongRoad = carHalfLength * Math.abs(Math.cos(angle)) + carHalfWidth * Math.abs(Math.sin(angle));
        const rearGap = (carX - halfLengthAlongRoad - (behind + carHalfLength)) / diagramUnitsPerMeter;
        const rearSlack = Math.max(0, preferredRearGap - rearGap);
        showViolation(parts['rear-cost'], parts['rear-slack'], parts['rear-penalty'], rearSlack, rearPenaltyWeight);
        showViolation(parts['road-cost'], parts['road-slack'], parts['road-penalty'], roadSlack, roadPenaltyWeight);
        show(parts['slack-marker'], roadSlack > 0);
        if (roadSlack > 0) {
          const markerX = carX + 33;
          parts['slack-bracket'].setAttribute('d', 'M' + (markerX - 4) + ' ' + sidewalkEdge + 'h8M' + markerX + ' ' +
            sidewalkEdge + 'V' + carY + 'm-4 0h8');
          parts['slack-symbol'].setAttribute('x', markerX + 8);
          parts['slack-symbol'].setAttribute('y', (sidewalkEdge + carY) / 2 + 4);
        }
      }
      parts.ahead.setAttribute('transform', 'translate(' + ahead + ' 144)');
      parts.behind.setAttribute('transform', 'translate(' + behind + ' 144)');
      figure.toggleAttribute('data-boxed', boxedIn);
      figure.toggleAttribute('data-road-penalty', roadPenalty);
      show(parts['track-zone'], mustClear);
      setRule(parts['front-rule'], boxedIn ? 'Blocked' : time >= stallAt ? 'Stopping' : 'Flowing', boxedIn ? 'binding' : '');
      setRule(parts['rear-rule'], boxedIn ? 'Blocked' : behind > -24 ? 'Closing' : 'Open', boxedIn ? 'binding' : '');
      setRule(parts['road-rule'], roadPenalty ? 'Soft' : 'Hard', 'binding');
      setRule(parts['track-rule'], cleared ? 'Cleared' : mustClear ? 'Hard' : time >= trainEntryAt ? 'Incoming' : 'No train',
        cleared ? 'cleared' : mustClear ? 'binding' : '');
      show(parts['ahead-label'], time >= stallAt);
      show(parts['behind-label'], boxedIn);
      parts.train.setAttribute('transform', 'translate(200 ' + trainY + ')');
      show(parts.train, time >= trainEntryAt);
      parts['train-label'].setAttribute('y', labelY);
      parts['detected-label'].setAttribute('y', labelY + 16);
      show(parts['train-label'], nose > 2 && trainY < 123);
      show(parts['detected-label'], seeingTrain && trainY < 106);
      show(parts.sensors, seeingTrain);
      show(parts.stall, time >= stallAt && time < solveAt);
      show(parts.error, !elastic && time >= deliveredAt);
      if (seeingTrain) {
        parts.sightcone.setAttribute('d', 'M200 133L186 ' + nose + 'H214Z');
        parts.sightline.setAttribute('d', 'M200 131V' + nose);
      }

      const driving = time >= driveAt && time < stallAt && carX < 193;
      show(parts.direction, driving);
      if (driving) {
        const tip = Math.min(carX + 34, 200);
        const barb = tip - 6;
        parts.direction.setAttribute('d', 'M' + carX + ' 162H' + tip +
          'M' + barb + ' 158L' + tip + ' 162L' + barb + ' 166');
      }
      show(escapePath, escape > 0);
      escapePath.setAttribute('stroke-dasharray', escape + ' 1');

      const request = beat.stage === 'relay' ? portion(time, relayAt, solveAt) : portion(time, 0, initialSolveAt);
      const response = beat.at === initialReplyAt
        ? portion(time, initialReplyAt, driveAt)
        : portion(time, replyAt, deliveredAt);
      parts.request.style.setProperty('--signal', (request * 100) + '%');
      parts.response.style.setProperty('--signal', (response * 100) + '%');
    }

    function stop() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      automatic = false;
      parts.play.textContent = elapsed >= end ? 'Replay' : elapsed > 0 ? 'Resume' : 'Play';
      parts.step.textContent = elapsed >= end ? 'Start over' : 'Step';
    }

    function play(auto) {
      automatic = auto;
      if (elapsed >= end) render(0);
      const from = elapsed;
      const start = performance.now();
      parts.play.textContent = 'Pause';
      parts.step.textContent = 'Step';

      function advance(now) {
        render(Math.min(end, from + Math.max(0, now - start) / 1000));
        if (elapsed >= end) {
          stop();
          updateAutoplay();
        } else frame = requestAnimationFrame(advance);
      }

      frame = requestAnimationFrame(advance);
    }

    parts.play.addEventListener('click', () => {
      manualOverride = true;
      if (frame === undefined) play(false);
      else stop();
      updateAutoplay();
    });
    parts.step.addEventListener('click', () => {
      manualOverride = true;
      const next = beats.find(beat => beat.at > elapsed);
      render(elapsed >= end ? 0 : next?.at ?? end);
      stop();
      updateAutoplay();
    });

    render(0);
    stop();
    return {
      view,
      canAutoplay: () => !manualOverride && elapsed < end,
      playingAutomatically: () => automatic,
      playingManually: () => frame !== undefined && !automatic,
      startAutomatically: () => { if (frame === undefined) play(true); },
      pauseAutomatically: () => { if (automatic) stop(); },
      applyPreferences: () => {
        if (document.hidden || motion.matches) stop();
        parts.play.hidden = motion.matches;
      },
    };
  }

  const scenes = Array.from(document.querySelectorAll('[data-crossing]'), prepareCrossing);
  const visibility = new Map();
  const minimumPlaybackVisibility = .45;

  function updateAutoplay() {
    const available = !motion.matches && !document.hidden && !scenes.some(scene => scene.playingManually());
    const next = available ? scenes.find(scene => {
      const requiredVisibility = scene.playingAutomatically() ? minimumPlaybackVisibility : 1;
      return scene.canAutoplay() && visibility.get(scene.view) >= requiredVisibility;
    }) : undefined;
    scenes.forEach(scene => {
      if (scene !== next) scene.pauseAutomatically();
    });
    next?.startAutomatically();
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      visibility.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0);
    });
    updateAutoplay();
  }, { threshold: [minimumPlaybackVisibility, 1] });

  function applyPreferences() {
    scenes.forEach(scene => scene.applyPreferences());
    updateAutoplay();
  }

  scenes.forEach(scene => observer.observe(scene.view));
  document.addEventListener('visibilitychange', applyPreferences);
  motion.addEventListener('change', applyPreferences);
  applyPreferences();
})();
