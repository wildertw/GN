/* Live fish tank for the Trophy Room (Ian's locker).
 *
 * The drawing code is the approved "Trophy Room Animated Fish Tank" prototype
 * (docs/design-handoff/live/fish-tank-source.html): flat cel shading, the 16-colour
 * style-bible palette, ink outlines. This file only wraps it so one tank can be
 * drawn on a small canvas inside the locker picture and on a large canvas with
 * controls (js/trophy-case.js decides where).
 *
 *   var tank = GNLive.createFishTank(canvas, { crop: {x,y,w,h}, scale: 0.4, transparent: true, onChange: fn });
 *   tank.start() / stop() / renderOnce()
 *   tank.feed() burst() addFish() tap() toggleNight() toggleSound()
 *   tank.dropAt(clientX, clientY)       click or tap inside the tank
 *   tank.attach(canvas2, crop2, scale2, transparent)   move the same tank to another canvas
 *   tank.destroy()
 */
(function () {
  'use strict';
  var W = 960, H = 580;
  // The part of the 960x580 scene that is cabinet (the rest is room backdrop).
  var CABINET_CROP = { x: 20, y: 20, w: 920, h: 544 };
  var FULL_CROP = { x: 0, y: 0, w: W, h: H };

  function createFishTank(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var running = false, raf = 0, lastTs = 0;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || CABINET_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype, unchanged except where marked ----
      const PAL = {
        ink: '#1B1208',
        frame: '#4B525A',
        frameDark: '#363C42',
        wall: '#8A929A',
        wallShade: '#6B737B',
        wood: '#7A5E48',
        woodShade: '#574131',
        trophyWood: '#A86434',
        trophyShade: '#78431F',
        gold: '#E8B238',
        goldShade: '#B8821B',
        cream: '#F7F1E3',
        white: '#EAE6DC',
        whiteShade: '#CFC9BC',
        blue: '#2E6BB0',
        blueDark: '#23538C',
        blueLight: '#4A88CC',
        blueNight: '#1E4675',
        blueNightDark: '#163559',
        red: '#C83E37',
        redShade: '#962B26',
        green: '#3B7A52',
        greenShade: '#285739',
        purple: '#6E468F',
        purpleShade: '#4E3068'
      };

      // Tank interior bounds inside the beveled cabinet frame
      const TANK = {
        x: 42,
        y: 52,
        w: 876,
        h: 446,
        waterY: 94,
        sandY: 438
      };

      // State
      let nightMode = false;
      let soundOn = false;
      let audioCtx = null;
      let fedCount = 0;
      let time = 0;
      let chestOpen = 0;
      let chestTimer = 2.5;
      let animFrameId = null;

      const pellets = [];
      const bubbles = [];
      const ripples = [];
      const pops = [];

      // Species templates strictly using the 16-color Style Bible palette
      const SPECIES = [
        { name: 'Clownfish', body: PAL.red, shade: PAL.redShade, fin: PAL.gold, stripe: PAL.white, size: 1.0, shape: 'clown' },
        { name: 'Trophy Goldfish', body: PAL.gold, shade: PAL.goldShade, fin: PAL.trophyWood, stripe: null, size: 1.12, shape: 'goldfish' },
        { name: 'Royal Tang', body: PAL.purple, shade: PAL.purpleShade, fin: PAL.gold, stripe: PAL.gold, size: 1.05, shape: 'tang' },
        { name: 'Emerald Puffer', body: PAL.green, shade: PAL.greenShade, fin: PAL.gold, stripe: PAL.white, size: 0.92, shape: 'round' },
        { name: 'Striped Sergeant', body: PAL.white, shade: PAL.whiteShade, fin: PAL.blue, stripe: PAL.blue, size: 0.96, shape: 'clown' },
        { name: 'Crimson Comet', body: PAL.red, shade: PAL.redShade, fin: PAL.white, stripe: null, size: 0.88, shape: 'goldfish' }
      ];

      const fishes = [];

      function rand(min, max) {
        return min + Math.random() * (max - min);
      }

      function createFish(speciesIdx, x, y) {
        const spec = SPECIES[speciesIdx % SPECIES.length];
        const dir = Math.random() < 0.5 ? 1 : -1;
        return {
          spec,
          x: x !== undefined ? x : rand(TANK.x + 110, TANK.x + TANK.w - 110),
          y: y !== undefined ? y : rand(TANK.waterY + 55, TANK.sandY - 55),
          vx: dir * rand(38, 68),
          vy: rand(-10, 10),
          baseSpeed: rand(44, 72),
          facing: dir,
          tailPhase: rand(0, Math.PI * 2),
          bobPhase: rand(0, Math.PI * 2),
          scale: spec.size * rand(0.92, 1.08),
          wanderTimer: rand(1.5, 4.0),
          scaredTimer: 0,
          chompTimer: 0
        };
      }

      // Initialize 6 fish
      for (let i = 0; i < 6; i++) {
        fishes.push(createFish(i));
      }

      // Static decorative rocks & gravel pebbles
      const pebbles = [];
      for (let i = 0; i < 34; i++) {
        const px = TANK.x + 18 + (i * 25.5) + rand(-6, 6);
        const py = TANK.sandY + rand(12, 46);
        pebbles.push({
          x: px,
          y: py,
          rx: rand(7, 15),
          ry: rand(4, 8),
          color: i % 3 === 0 ? PAL.wall : (i % 3 === 1 ? PAL.wood : PAL.whiteShade)
        });
      }

      // Kelp stalks
      const kelps = [
        { x: TANK.x + 62, h: 210, swayOffset: 0.0, blades: 6, color: PAL.green, shade: PAL.greenShade },
        { x: TANK.x + 96, h: 155, swayOffset: 1.4, blades: 5, color: PAL.green, shade: PAL.greenShade },
        { x: TANK.x + 312, h: 135, swayOffset: 2.3, blades: 4, color: PAL.green, shade: PAL.greenShade },
        { x: TANK.x + 788, h: 225, swayOffset: 0.7, blades: 7, color: PAL.green, shade: PAL.greenShade },
        { x: TANK.x + 826, h: 165, swayOffset: 3.1, blades: 5, color: PAL.green, shade: PAL.greenShade }
      ];

      // Initial ambient bubbles
      for (let i = 0; i < 16; i++) {
        bubbles.push({
          x: rand(TANK.x + 40, TANK.x + TANK.w - 40),
          y: rand(TANK.waterY + 20, TANK.sandY - 10),
          r: rand(4, 10),
          vy: rand(26, 54),
          wobble: rand(0, Math.PI * 2)
        });
      }

      // Web Audio sound effects (synthesized, zero external files)
      function ensureAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
      }

      function playTone(freqStart, freqEnd, duration, vol) {
        if (!soundOn) return;
        ensureAudio();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration);
      }

      function playBubbleSound() {
        playTone(320 + Math.random() * 140, 760 + Math.random() * 180, 0.08, 0.06);
      }

      function playPlopSound() {
        playTone(480, 210, 0.09, 0.08);
      }

      function playChompSound() {
        playTone(260, 520, 0.07, 0.07);
      }

      function playTapSound() {
        playTone(620, 310, 0.06, 0.09);
      }

      // Helper: Rounded rectangle path
      function roundRectPath(c, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + rr, y);
        c.lineTo(x + w - rr, y);
        c.quadraticCurveTo(x + w, y, x + w, y + rr);
        c.lineTo(x + w, y + h - rr);
        c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        c.lineTo(x + rr, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - rr);
        c.lineTo(x, y + rr);
        c.quadraticCurveTo(x, y, x + rr, y);
        c.closePath();
      }

      function updateReadout() {
        if (onChange) onChange({ fish: fishes.length, fed: fedCount });
      }

      function dropFood(x, y, count) {
        const n = count || 3;
        for (let i = 0; i < n; i++) {
          pellets.push({
            x: Math.max(TANK.x + 28, Math.min(TANK.x + TANK.w - 28, x + rand(-22, 22))),
            y: Math.max(TANK.waterY + 6, Math.min(TANK.sandY - 20, y + rand(-10, 10))),
            vy: rand(22, 34),
            vx: rand(-8, 8),
            r: rand(4.5, 6),
            wobble: rand(0, Math.PI * 2)
          });
        }
        playPlopSound();
      }

      function spawnBubbleBurst(originX, originY, count) {
        for (let i = 0; i < count; i++) {
          bubbles.push({
            x: originX + rand(-24, 24),
            y: originY + rand(-12, 8),
            r: rand(4, 11),
            vy: rand(45, 90),
            wobble: rand(0, Math.PI * 2)
          });
        }
        playBubbleSound();
      }

      function triggerTapGlass(tx, ty) {
        const cx = tx !== undefined ? tx : TANK.x + TANK.w * 0.5;
        const cy = ty !== undefined ? ty : TANK.y + TANK.h * 0.45;
        ripples.push({ x: cx, y: cy, r: 10, maxR: 130, alpha: 1 });
        playTapSound();
        for (const f of fishes) {
          const dx = f.x - cx;
          const dy = f.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          f.vx = (dx / dist) * 195;
          f.vy = (dy / dist) * 90;
          f.facing = f.vx >= 0 ? 1 : -1;
          f.scaredTimer = 1.1;
        }
      }

      // ---- DRAWING FUNCTIONS (Strict 3-value flat cel shading, #1B1208 outlines, upper-left #F7F1E3 highlights) ----

      function drawCabinetAndBackdrop() {
        // Outer room background
        if (!TRANSPARENT) {
          ctx.fillStyle = nightMode ? '#0B1A12' : '#11281B';
          ctx.fillRect(0, 0, W, H);
        }

        // Walnut cabinet stand base under tank
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        roundRectPath(ctx, 20, 508, W - 40, 56, 10);
        ctx.fillStyle = PAL.wood;
        ctx.fill();
        ctx.stroke();

        // Hard cel shadow on lower half of walnut base
        ctx.save();
        roundRectPath(ctx, 22, 510, W - 44, 52, 8);
        ctx.clip();
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(20, 542, W - 40, 26);
        // Specular highlight pill on top-left of walnut stand
        roundRectPath(ctx, 36, 516, 110, 6, 3);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.restore();

        // Re-stroke walnut stand outline cleanly
        roundRectPath(ctx, 20, 508, W - 40, 56, 10);
        ctx.stroke();

        // Outer beveled slate-gray tank frame (matching Board 4 locker frame!)
        roundRectPath(ctx, 26, 20, W - 52, 492, 18);
        ctx.fillStyle = PAL.frame;
        ctx.fill();
        ctx.stroke();

        // Crisp upper-left cream specular highlight strip on outer frame (Board 4 signature!)
        ctx.beginPath();
        ctx.moveTo(32, 130);
        ctx.lineTo(32, 36);
        ctx.quadraticCurveTo(32, 26, 44, 26);
        ctx.lineTo(240, 26);
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.cream;
        ctx.stroke();

        // Inner bevel shadow
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = PAL.ink;
        roundRectPath(ctx, TANK.x, TANK.y, TANK.w, TANK.h, 6);
        ctx.fillStyle = nightMode ? '#2B3540' : PAL.wall;
        ctx.fill();

        // Subtle vertical slats visible above waterline (nod to Board 4 locker back panel!)
        ctx.save();
        roundRectPath(ctx, TANK.x, TANK.y, TANK.w, TANK.h, 6);
        ctx.clip();

        ctx.strokeStyle = nightMode ? '#1F2730' : PAL.wallShade;
        ctx.lineWidth = 2;
        for (let sx = TANK.x + 88; sx < TANK.x + TANK.w; sx += 88) {
          ctx.beginPath();
          ctx.moveTo(sx, TANK.y);
          ctx.lineTo(sx, TANK.waterY + 12);
          ctx.stroke();
        }

        // Flat cel water body (zero gradients — 2 flat cel water depth bands!)
        const waterTop = nightMode ? PAL.blueNight : PAL.blue;
        const waterDeep = nightMode ? PAL.blueNightDark : PAL.blueDark;

        // Rippling surface polyline
        ctx.beginPath();
        ctx.moveTo(TANK.x, TANK.y + TANK.h);
        ctx.lineTo(TANK.x, TANK.waterY);
        for (let wx = TANK.x; wx <= TANK.x + TANK.w; wx += 18) {
          const wy = TANK.waterY + Math.sin(wx * 0.022 + time * 2.4) * 3.5;
          ctx.lineTo(wx, wy);
        }
        ctx.lineTo(TANK.x + TANK.w, TANK.y + TANK.h);
        ctx.closePath();
        ctx.fillStyle = waterTop;
        ctx.fill();

        // Lower-right hard cel depth band
        ctx.fillStyle = waterDeep;
        ctx.fillRect(TANK.x, TANK.sandY - 90, TANK.w, 160);

        // Crisp flat cel surface foam/highlight ribbon
        ctx.beginPath();
        for (let wx = TANK.x; wx <= TANK.x + TANK.w; wx += 18) {
          const wy = TANK.waterY + Math.sin(wx * 0.022 + time * 2.4) * 3.5;
          if (wx === TANK.x) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.lineWidth = 5;
        ctx.strokeStyle = nightMode ? '#3A6FA8' : PAL.blueLight;
        ctx.stroke();

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Flat cel sand / gravel floor
        ctx.beginPath();
        ctx.moveTo(TANK.x, TANK.y + TANK.h);
        ctx.lineTo(TANK.x, TANK.sandY);
        ctx.quadraticCurveTo(TANK.x + 220, TANK.sandY - 12, TANK.x + 440, TANK.sandY + 2);
        ctx.quadraticCurveTo(TANK.x + 680, TANK.sandY + 14, TANK.x + TANK.w, TANK.sandY - 6);
        ctx.lineTo(TANK.x + TANK.w, TANK.y + TANK.h);
        ctx.closePath();
        ctx.fillStyle = PAL.white;
        ctx.fill();

        // Hard cel sand shadow along bottom edge
        ctx.fillStyle = PAL.whiteShade;
        ctx.fillRect(TANK.x, TANK.sandY + 24, TANK.w, 40);

        // Sand top outline
        ctx.beginPath();
        ctx.moveTo(TANK.x, TANK.sandY);
        ctx.quadraticCurveTo(TANK.x + 220, TANK.sandY - 12, TANK.x + 440, TANK.sandY + 2);
        ctx.quadraticCurveTo(TANK.x + 680, TANK.sandY + 14, TANK.x + TANK.w, TANK.sandY - 6);
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Gravel pebbles
        for (const p of pebbles) {
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }

        ctx.restore();
      }

      function drawKelp(k) {
        const baseX = k.x;
        const baseY = TANK.sandY + 4;
        const segs = k.blades;
        const segH = k.h / segs;

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Draw leafy cel-shaded kelp blades
        let prevX = baseX;
        let prevY = baseY;
        for (let i = 1; i <= segs; i++) {
          const t = i / segs;
          const sway = Math.sin(time * 1.9 + k.swayOffset + i * 0.6) * (10 + t * 14);
          const nx = baseX + sway;
          const ny = baseY - i * segH;

          // Leaf blade on alternating sides
          const side = i % 2 === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY - 4);
          ctx.quadraticCurveTo(
            prevX + side * 26,
            (prevY + ny) * 0.5 - 6,
            nx + side * 14,
            ny + 4
          );
          ctx.quadraticCurveTo(
            nx + side * 4,
            ny + 14,
            prevX,
            prevY - 4
          );
          ctx.fillStyle = i % 2 === 0 ? k.color : k.shade;
          ctx.fill();
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          // Stem segment
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(nx, ny);
          ctx.lineWidth = 4;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          prevX = nx;
          prevY = ny;
        }
        ctx.restore();
      }

      function drawCoralAndAnemone() {
        // Red branch coral (center-right)
        const cx = TANK.x + 540;
        const cy = TANK.sandY + 4;
        ctx.save();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(cx - 10, cy);
        ctx.lineTo(cx - 14, cy - 38);
        ctx.lineTo(cx - 34, cy - 64);
        ctx.arc(cx - 30, cy - 68, 7, Math.PI, 0);
        ctx.lineTo(cx - 12, cy - 48);
        ctx.lineTo(cx - 4, cy - 84);
        ctx.arc(cx + 3, cy - 84, 7, Math.PI, 0);
        ctx.lineTo(cx + 8, cy - 52);
        ctx.lineTo(cx + 28, cy - 70);
        ctx.arc(cx + 32, cy - 66, 7, Math.PI, 0);
        ctx.lineTo(cx + 14, cy - 36);
        ctx.lineTo(cx + 12, cy);
        ctx.closePath();
        ctx.fillStyle = PAL.red;
        ctx.fill();
        ctx.stroke();

        // Purple swaying anemone (left-center)
        const ax = TANK.x + 382;
        const ay = TANK.sandY + 6;
        for (let i = -2; i <= 2; i++) {
          const sway = Math.sin(time * 2.6 + i * 0.8) * 5;
          ctx.beginPath();
          ctx.moveTo(ax + i * 7, ay - 8);
          ctx.quadraticCurveTo(ax + i * 11 + sway, ay - 30, ax + i * 13 + sway, ay - 46);
          ctx.lineWidth = 10;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          ctx.lineWidth = 5;
          ctx.strokeStyle = i > 0 ? PAL.purpleShade : PAL.purple;
          ctx.stroke();

          // Cream tip dot
          ctx.beginPath();
          ctx.arc(ax + i * 13 + sway, ay - 46, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }
        // Anemone base
        roundRectPath(ctx, ax - 24, ay - 14, 48, 16, 8);
        ctx.fillStyle = PAL.purpleShade;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        ctx.restore();
      }

      // Easter Egg: Sunken Greenville Natives Carved Wooden Football Trophy (Board 1 exact silhouette!)
      function drawSunkenTrophy() {
        const tx = TANK.x + 215;
        const ty = TANK.sandY + 2;

        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-0.07); // Slight natural sunken tilt on the sand
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Stepped wooden pedestal base
        roundRectPath(ctx, -44, -14, 88, 14, 3);
        ctx.fillStyle = PAL.trophyShade;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        roundRectPath(ctx, -36, -54, 72, 42, 3);
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();
        ctx.stroke();

        // Hard cel right shadow on pedestal
        ctx.fillStyle = PAL.trophyShade;
        ctx.fillRect(14, -52, 20, 38);
        ctx.strokeRect(-36, -54, 72, 42);

        // Blank brass front plaque
        roundRectPath(ctx, -22, -46, 44, 24, 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        // Plaque cel highlight
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(-18, -42, 12, 4);

        // Pedestal top lip
        roundRectPath(ctx, -40, -64, 80, 12, 3);
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Upright carved wooden football
        ctx.beginPath();
        ctx.ellipse(0, -104, 26, 42, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();

        // Hard cel shadow on right half of football
        ctx.save();
        ctx.clip();
        ctx.beginPath();
        ctx.ellipse(14, -100, 24, 44, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.trophyShade;
        ctx.fill();
        // Upper-left cream specular pill
        ctx.beginPath();
        ctx.ellipse(-11, -124, 4, 10, 0.35, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.restore();

        // Football outer outline
        ctx.beginPath();
        ctx.ellipse(0, -104, 26, 42, 0, 0, Math.PI * 2);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Cream football laces
        ctx.beginPath();
        ctx.moveTo(0, -124);
        ctx.lineTo(0, -86);
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.cream;
        ctx.stroke();
        for (let ly = -120; ly <= -90; ly += 7.5) {
          ctx.beginPath();
          ctx.moveTo(-6, ly);
          ctx.lineTo(6, ly);
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = PAL.cream;
          ctx.stroke();
        }

        ctx.restore();
      }

      // Animated Bubbling Treasure Chest (right side)
      function drawTreasureChest() {
        const cx = TANK.x + 690;
        const cy = TANK.sandY + 4;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Chest lower box
        roundRectPath(ctx, -44, -46, 88, 46, 5);
        ctx.fillStyle = PAL.wood;
        ctx.fill();
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Right cel shadow
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(16, -44, 26, 42);
        roundRectPath(ctx, -44, -46, 88, 46, 5);
        ctx.stroke();

        // Gold straps & lock plate
        ctx.fillStyle = PAL.gold;
        ctx.fillRect(-34, -46, 10, 46);
        ctx.fillRect(24, -46, 10, 46);
        ctx.strokeRect(-34, -46, 10, 46);
        ctx.strokeRect(24, -46, 10, 46);

        // Glowing gold coins visible when lid opens
        if (chestOpen > 0.05) {
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.arc(i * 12, -46 - Math.abs(i % 2) * 5, 8, 0, Math.PI * 2);
            ctx.fillStyle = i % 2 === 0 ? PAL.gold : PAL.goldShade;
            ctx.fill();
            ctx.lineWidth = 2.4;
            ctx.strokeStyle = PAL.ink;
            ctx.stroke();
          }
        }

        // Hinged chest lid
        ctx.save();
        ctx.translate(-44, -46);
        ctx.rotate(-chestOpen * 0.65);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -14);
        ctx.quadraticCurveTo(44, -34, 88, -14);
        ctx.lineTo(88, 0);
        ctx.closePath();
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Lid gold bands
        ctx.fillStyle = PAL.gold;
        ctx.fillRect(10, -21, 10, 21);
        ctx.fillRect(68, -21, 10, 21);
        ctx.strokeRect(10, -21, 10, 21);
        ctx.strokeRect(68, -21, 10, 21);

        // Upper-left cream highlight pill on lid
        roundRectPath(ctx, 24, -18, 22, 4.5, 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.restore();

        // Front brass clasp
        roundRectPath(ctx, -9, -42, 18, 16, 3);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        ctx.restore();
      }

      // Draw one cel-shaded cartoon fish
      function drawFish(f) {
        const s = f.scale;
        const wag = Math.sin(f.tailPhase) * 8;
        const finWag = Math.sin(f.tailPhase * 1.2) * 0.25;

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(f.facing * s, s);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Tail fin
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        if (f.spec.shape === 'goldfish') {
          ctx.quadraticCurveTo(-40, -22 + wag * 0.6, -46, -16 + wag);
          ctx.quadraticCurveTo(-36, 0 + wag * 0.3, -46, 16 + wag);
          ctx.quadraticCurveTo(-40, 22 + wag * 0.6, -22, 0);
        } else {
          ctx.lineTo(-40, -15 + wag);
          ctx.quadraticCurveTo(-33, 0 + wag * 0.4, -40, 15 + wag);
          ctx.closePath();
        }
        ctx.fillStyle = f.spec.fin;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Dorsal fin
        ctx.beginPath();
        ctx.moveTo(-10, -16);
        ctx.quadraticCurveTo(2, -31, 14, -15);
        ctx.closePath();
        ctx.fillStyle = f.spec.fin;
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Body silhouette
        const rx = f.spec.shape === 'round' ? 24 : 28;
        const ry = f.spec.shape === 'round' ? 22 : (f.spec.shape === 'tang' ? 21 : 18);

        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = f.spec.body;
        ctx.fill();

        // Clip interior stripes + hard cel lower shadow + upper-left highlight
        ctx.save();
        ctx.clip();

        // Stripes if species has them
        if (f.spec.stripe) {
          ctx.fillStyle = f.spec.stripe;
          ctx.fillRect(-6, -ry - 2, 10, ry * 2 + 4);
          if (f.spec.shape === 'clown') {
            ctx.fillRect(10, -ry - 2, 7, ry * 2 + 4);
          }
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = PAL.ink;
          ctx.strokeRect(-6, -ry - 2, 10, ry * 2 + 4);
          if (f.spec.shape === 'clown') {
            ctx.strokeRect(10, -ry - 2, 7, ry * 2 + 4);
          }
        }

        // Hard cel lower-right belly shadow
        ctx.beginPath();
        ctx.ellipse(2, 10, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = f.spec.shade;
        ctx.globalAlpha = 0.42;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Single crisp upper-left #F7F1E3 highlight pill
        ctx.beginPath();
        ctx.ellipse(-6, -ry + 6, 8, 3.2, -0.25, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.restore();

        // Body outline
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Side pectoral fin
        ctx.save();
        ctx.translate(2, 6);
        ctx.rotate(finWag);
        ctx.beginPath();
        ctx.ellipse(-4, 4, 8, 5, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = f.spec.fin;
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.restore();

        // Big expressive cartoon eye
        ctx.beginPath();
        ctx.arc(rx - 10, -4, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(rx - 8.5, -4, 2.7, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();

        // Tiny eye specular dot
        ctx.beginPath();
        ctx.arc(rx - 10, -5.5, 1.1, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // Mouth (opens briefly when chomping food)
        ctx.beginPath();
        if (f.chompTimer > 0) {
          ctx.arc(rx - 2, 5, 4, 0, Math.PI * 2);
          ctx.fillStyle = PAL.ink;
          ctx.fill();
        } else {
          ctx.moveTo(rx - 2, 4);
          ctx.quadraticCurveTo(rx - 6, 7, rx - 10, 5);
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }

        ctx.restore();
      }

      function drawPellets() {
        for (const p of pellets) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = PAL.trophyWood;
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(p.x - 1.5, p.y - 1.5, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
        }
      }

      function drawBubbles() {
        for (const b of bubbles) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fillStyle = nightMode ? '#5A9BD4' : '#8CC5F2';
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          // Upper-left crisp #F7F1E3 highlight dot
          ctx.beginPath();
          ctx.arc(b.x - b.r * 0.34, b.y - b.r * 0.34, Math.max(1.5, b.r * 0.28), 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
        }
      }

      function drawRipplesAndPops() {
        for (const r of ripples) {
          ctx.save();
          ctx.globalAlpha = r.alpha;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = PAL.cream;
          ctx.stroke();
          ctx.restore();
        }

        for (const pop of pops) {
          ctx.save();
          ctx.globalAlpha = pop.alpha;
          ctx.strokeStyle = PAL.cream;
          ctx.lineWidth = 2.5;
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(pop.x + Math.cos(ang) * pop.r, pop.y + Math.sin(ang) * pop.r);
            ctx.lineTo(pop.x + Math.cos(ang) * (pop.r + 5), pop.y + Math.sin(ang) * (pop.r + 5));
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      function drawGlassOverlayAndFrameRim() {
        // Crisp diagonal flat cel glass reflection stripes (zero gradients!)
        ctx.save();
        roundRectPath(ctx, TANK.x, TANK.y, TANK.w, TANK.h, 6);
        ctx.clip();

        ctx.fillStyle = PAL.cream;
        ctx.globalAlpha = nightMode ? 0.08 : 0.14;
        ctx.beginPath();
        ctx.moveTo(TANK.x + 80, TANK.y);
        ctx.lineTo(TANK.x + 145, TANK.y);
        ctx.lineTo(TANK.x + 35, TANK.y + 180);
        ctx.lineTo(TANK.x - 10, TANK.y + 180);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(TANK.x + 162, TANK.y);
        ctx.lineTo(TANK.x + 182, TANK.y);
        ctx.lineTo(TANK.x + 72, TANK.y + 180);
        ctx.lineTo(TANK.x + 52, TANK.y + 180);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Crisp inner tank border stroke
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        roundRectPath(ctx, TANK.x, TANK.y, TANK.w, TANK.h, 6);
        ctx.stroke();

        // Top aquarium hood lamp bar
        roundRectPath(ctx, TANK.x + 170, 26, TANK.w - 340, 18, 6);
        ctx.fillStyle = nightMode ? PAL.purple : PAL.gold;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
      }

      // ---- UPDATE LOOP ----

      function update(dt) {
        time += dt;

        // Treasure chest periodic bubble cycle
        chestTimer -= dt;
        if (chestTimer <= 0) {
          if (chestOpen < 0.5) {
            chestOpen = 1;
            chestTimer = 2.6;
            spawnBubbleBurst(TANK.x + 690, TANK.sandY - 30, 7);
          } else {
            chestOpen = 0;
            chestTimer = rand(4.5, 7.5);
          }
        }

        // Ambient air-stone bubbles near left driftwood/trophy
        if (Math.random() < dt * 2.4) {
          bubbles.push({
            x: TANK.x + 150 + rand(-14, 14),
            y: TANK.sandY - 4,
            r: rand(3.5, 8.5),
            vy: rand(34, 62),
            wobble: rand(0, Math.PI * 2)
          });
        }

        // Update pellets
        for (let i = pellets.length - 1; i >= 0; i--) {
          const p = pellets[i];
          p.wobble += dt * 3;
          p.y += p.vy * dt;
          p.x += Math.sin(p.wobble) * 10 * dt;
          if (p.y > TANK.sandY + 2) {
            pellets.splice(i, 1);
          }
        }

        // Update bubbles
        for (let i = bubbles.length - 1; i >= 0; i--) {
          const b = bubbles[i];
          b.wobble += dt * 3.5;
          b.y -= b.vy * dt;
          b.x += Math.sin(b.wobble) * 14 * dt;
          if (b.y - b.r <= TANK.waterY + 2) {
            pops.push({ x: b.x, y: TANK.waterY + 2, r: b.r * 0.6, alpha: 1 });
            bubbles.splice(i, 1);
          }
        }

        // Update ripples & pops
        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i];
          r.r += 240 * dt;
          r.alpha = Math.max(0, 1 - r.r / r.maxR);
          if (r.alpha <= 0) ripples.splice(i, 1);
        }
        for (let i = pops.length - 1; i >= 0; i--) {
          const pop = pops[i];
          pop.r += 24 * dt;
          pop.alpha -= 3.2 * dt;
          if (pop.alpha <= 0) pops.splice(i, 1);
        }

        // Update fish AI & swimming
        for (const f of fishes) {
          f.tailPhase += dt * (f.scaredTimer > 0 ? 18 : 8.5);
          f.bobPhase += dt * 2.2;
          if (f.scaredTimer > 0) f.scaredTimer -= dt;
          if (f.chompTimer > 0) f.chompTimer -= dt;

          // Look for nearest pellet
          let nearest = null;
          let bestDist = 260;
          if (f.scaredTimer <= 0 && pellets.length > 0) {
            for (const p of pellets) {
              const d = Math.hypot(p.x - f.x, p.y - f.y);
              if (d < bestDist) {
                bestDist = d;
                nearest = p;
              }
            }
          }

          if (nearest) {
            const dx = nearest.x - f.x;
            const dy = nearest.y - f.y;
            const dist = Math.hypot(dx, dy) || 1;
            const targetVx = (dx / dist) * (f.baseSpeed * 1.9);
            const targetVy = (dy / dist) * (f.baseSpeed * 1.5);
            f.vx += (targetVx - f.vx) * Math.min(1, dt * 4.5);
            f.vy += (targetVy - f.vy) * Math.min(1, dt * 4.5);

            if (dist < 24) {
              const idx = pellets.indexOf(nearest);
              if (idx !== -1) pellets.splice(idx, 1);
              f.chompTimer = 0.25;
              fedCount++;
              updateReadout();
              playChompSound();
              pops.push({ x: nearest.x, y: nearest.y, r: 4, alpha: 1 });
            }
          } else if (f.scaredTimer <= 0) {
            f.wanderTimer -= dt;
            if (f.wanderTimer <= 0) {
              f.wanderTimer = rand(1.8, 4.5);
              const targetDir = Math.random() < 0.72 ? f.facing : -f.facing;
              f.vx = targetDir * rand(f.baseSpeed * 0.75, f.baseSpeed * 1.15);
              f.vy = rand(-18, 18);
            }
            // Gentle damping back to cruise speed
            const curSpeed = Math.abs(f.vx);
            if (curSpeed > f.baseSpeed * 1.25) {
              f.vx *= (1 - dt * 2.2);
            }
          } else {
            f.vx *= (1 - dt * 1.6);
            f.vy *= (1 - dt * 1.6);
          }

          f.x += f.vx * dt;
          f.y += (f.vy + Math.sin(f.bobPhase) * 8) * dt;

          if (Math.abs(f.vx) > 6) {
            f.facing = f.vx >= 0 ? 1 : -1;
          }

          // Soft tank walls
          const marginX = 52 * f.scale;
          if (f.x < TANK.x + marginX) {
            f.x = TANK.x + marginX;
            f.vx = Math.abs(f.vx) || f.baseSpeed;
            f.facing = 1;
          } else if (f.x > TANK.x + TANK.w - marginX) {
            f.x = TANK.x + TANK.w - marginX;
            f.vx = -Math.abs(f.vx) || -f.baseSpeed;
            f.facing = -1;
          }

          const minY = TANK.waterY + 34;
          const maxY = TANK.sandY - 36;
          if (f.y < minY) {
            f.y = minY;
            f.vy = Math.abs(f.vy);
          } else if (f.y > maxY) {
            f.y = maxY;
            f.vy = -Math.abs(f.vy);
          }
        }
      }
      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawCabinetAndBackdrop();
        for (const k of kelps) drawKelp(k);
        drawCoralAndAnemone();
        drawSunkenTrophy();
        drawTreasureChest();
        drawPellets();
        for (const f of fishes) drawFish(f);
        drawBubbles();
        drawRipplesAndPops();
        drawGlassOverlayAndFrameRim();
      }

      function frame(ts) {
        if (!running) return;
        if (!lastTs) lastTs = ts;
        var dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function start() {
      if (running) return;
      running = true;
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function renderOnce() { render(); }

    function toCanvasPoint(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return { x: crop.x + (clientX - r.left) / r.width * crop.w, y: crop.y + (clientY - r.top) / r.height * crop.h };
    }

    var api = {
      start: start, stop: stop, renderOnce: renderOnce, attach: attach,
      isRunning: function () { return running; },
      feed: function () { dropFood(rand(TANK.x + 140, TANK.x + TANK.w - 140), TANK.waterY + 12, 5); if (!running) render(); },
      burst: function () {
        chestOpen = 1; chestTimer = 3.2;
        spawnBubbleBurst(TANK.x + 690, TANK.sandY - 26, 14);
        spawnBubbleBurst(TANK.x + 165, TANK.sandY - 8, 8);
      },
      addFish: function () {
        if (fishes.length >= 12) {
          fishes.length = 6;
          spawnBubbleBurst(TANK.x + TANK.w / 2, TANK.waterY + 80, 8);
        } else {
          var nf = createFish(fishes.length, rand(TANK.x + 160, TANK.x + TANK.w - 160), TANK.waterY + 45);
          fishes.push(nf);
          spawnBubbleBurst(nf.x, nf.y, 6);
        }
        updateReadout();
        return fishes.length >= 12;
      },
      tap: function () { triggerTapGlass(); },
      toggleNight: function () { nightMode = !nightMode; if (!running) render(); return nightMode; },
      toggleSound: function () {
        soundOn = !soundOn;
        if (soundOn) { ensureAudio(); playBubbleSound(); }
        return soundOn;
      },
      dropAt: function (clientX, clientY) {
        var p = toCanvasPoint(clientX, clientY);
        if (p.x > TANK.x && p.x < TANK.x + TANK.w && p.y > TANK.y && p.y < TANK.sandY) {
          dropFood(p.x, Math.max(p.y, TANK.waterY + 8), 3);
          if (!running) render();
        }
      },
      act: function (name) {
        if (name === 'feed') this.feed();
        else if (name === 'burst') this.burst();
        else if (name === 'add') { var capped = this.addFish(); return { label: capped ? 'Reset (6 Fish)' : '+ Add Fish' }; }
        else if (name === 'tap') this.tap();
        else if (name === 'night') { var n = this.toggleNight(); return { label: n ? 'Day Lamp' : 'Night Lamp', pressed: n }; }
        else if (name === 'sound') { var so = this.toggleSound(); return { label: so ? 'Sound: On' : 'Sound: Off', pressed: so }; }
        return {};
      },
      enableKeys: function () {},
      counts: function () { return { fish: fishes.length, fed: fedCount }; },
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        stop();
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
    updateReadout();
    render();
    return api;
  }

  // ===========================================================================
  // 1998 PC running a Doom-style shooter (Waivers' locker)
  // Drawing code: docs/design-handoff/live/doom-pc-source.html, unchanged except where marked.
  // ===========================================================================
  var DOOM_CROP = { x: 200, y: 20, w: 560, h: 570 };   // monitor, PC case and keyboard (no speakers, mouse, wall)
  var DOOM_FULL = { x: 0, y: 0, w: 960, h: 590 };

  function createDoomPc(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var running = false, raf = 0, lastTs = 0, keysOn = false;
    const W = 960, H = 590;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || DOOM_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        trophyWood: "#A86434",
        trophyWoodShade: "#78431F",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        beigeShade: "#C6BFB0",
        beigeDeep: "#9C9688",
        blue: "#2E6BB0",
        blueShade: "#1E4B7F",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenShade: "#265437",
        purple: "#6E468F",
        purpleShade: "#4B2E64",
        crtDark: "#1C1A19",
        floorDark: "#3B3937",
        ceilDark: "#2E3339"
      };

      // CRT Inner Screen Viewport Coordinates
      const SCR = {
        x: 278,
        y: 66,
        w: 404,
        h: 256,
        r: 14
      };

      // State
      let autoDemo = true;
      let weapon = "shotgun"; // "shotgun" | "plasma"
      let scanlines = true;
      let powerOn = true;
      let powerAnim = 1.0; // 1 = fully on, 0 = off
      let soundOn = false;
      let audioCtx = null;
            let lastTime = 0;

      // Input state
      const keys = {};

      // Simple 12x12 Doom-style techbase dungeon map
      // 1 = slate tech wall, 2 = rust/wood tech wall, 3 = crimson bulkhead
      const MAP = [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1],
        [1, 0, 3, 0, 0, 2, 0, 2, 2, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 2, 0, 0, 0, 0, 3, 0, 0, 1],
        [1, 2, 0, 2, 0, 0, 0, 0, 3, 0, 2, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 3, 0, 0, 2, 0, 0, 2, 0, 0, 1],
        [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ];
      const MAP_W = MAP[0].length;
      const MAP_H = MAP.length;

      // Demo waypoint loop (wide open corridor centerlines)
      const WAYPOINTS = [
        { x: 2.0, y: 3.5 },
        { x: 6.5, y: 3.5 },
        { x: 9.8, y: 3.5 },
        { x: 9.8, y: 6.5 },
        { x: 6.5, y: 6.5 },
        { x: 2.0, y: 6.5 }
      ];
      let wpIndex = 1;

      const player = {
        x: 1.8,
        y: 3.5,
        angle: 0.0,
        bob: 0,
        hp: 100,
        armor: 50,
        ammo: 42,
        frags: 0,
        recoil: 0,
        muzzleTimer: 0,
        hurtTimer: 0,
        faceLook: 0,
        faceTimer: 0,
        grinTimer: 0,
        fireCooldown: 0
      };

      // Enemies (cartoon cel-shaded imps & cacodemons)
      const SPAWN_POINTS = [
        { x: 4.7, y: 3.3, type: "caco" },
        { x: 7.4, y: 3.6, type: "imp" },
        { x: 9.8, y: 6.2, type: "caco" },
        { x: 6.6, y: 6.5, type: "imp" },
        { x: 3.5, y: 6.5, type: "caco" },
        { x: 1.8, y: 8.1, type: "imp" }
      ];

      let enemies = [];
      let projectiles = [];
      let particles = [];
      let hddBlinkTimer = 0;
      let keyPressVisual = { left: 0, right: 0, up: 0, fire: 0 };

      function spawnEnemies() {
        enemies = SPAWN_POINTS.map((sp, i) => ({
          id: i,
          x: sp.x,
          y: sp.y,
          homeX: sp.x,
          homeY: sp.y,
          type: sp.type,
          hp: sp.type === "caco" ? 3 : 2,
          alive: true,
          respawnTimer: 0,
          hitFlash: 0,
          attackTimer: 1.5 + (i % 3) * 0.9,
          bobPhase: i * 1.3
        }));
      }

      spawnEnemies();

      // Web Audio API Retro 90s Synth SFX
      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playSound(kind) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        if (kind === "shotgun") {
          // Punchy noise burst + low thump
          const bufSize = Math.floor(audioCtx.sampleRate * 0.16);
          const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.8);
          }
          const noise = audioCtx.createBufferSource();
          noise.buffer = buf;
          const filter = audioCtx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(1100, now);
          filter.frequency.exponentialRampToValueAtTime(180, now + 0.16);
          const gain = audioCtx.createGain();
          gain.gain.setValueAtTime(0.24, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(audioCtx.destination);
          noise.start(now);
        } else if (kind === "plasma") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(760, now);
          osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.11);
        } else if (kind === "frag") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(220, now);
          osc.frequency.exponentialRampToValueAtTime(70, now + 0.18);
          gain.gain.setValueAtTime(0.15, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.18);
        } else if (kind === "power") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(powerOn ? 140 : 520, now);
          osc.frequency.exponentialRampToValueAtTime(powerOn ? 520 : 90, now + 0.18);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.18);
        }
      }

      // Map collision helper
      function isWall(x, y) {
        const mx = Math.floor(x);
        const my = Math.floor(y);
        if (mx < 0 || my < 0 || mx >= MAP_W || my >= MAP_H) return true;
        return MAP[my][mx] > 0;
      }

      function normalizeAngle(a) {
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return a;
      }

      function fireWeapon() {
        if (!powerOn || player.fireCooldown > 0) return;
        player.fireCooldown = weapon === "shotgun" ? 0.36 : 0.16;
        player.recoil = 1.0;
        player.muzzleTimer = weapon === "shotgun" ? 0.11 : 0.08;
        player.ammo = player.ammo > 1 ? player.ammo - 1 : 50;
        keyPressVisual.fire = 0.16;
        hddBlinkTimer = 0.25;
        playSound(weapon);

        // Hitscan check along player view cone
        let bestTarget = null;
        let bestDist = 999;
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6.5) continue;
          const angleTo = Math.atan2(dy, dx);
          const diff = Math.abs(normalizeAngle(angleTo - player.angle));
          const hitCone = weapon === "shotgun" ? 0.24 : 0.18;
          if (diff < hitCone && dist < bestDist) {
            // Line of sight check
            let blocked = false;
            const steps = Math.ceil(dist * 6);
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              if (isWall(player.x + dx * t, player.y + dy * t)) {
                blocked = true;
                break;
              }
            }
            if (!blocked) {
              bestTarget = e;
              bestDist = dist;
            }
          }
        }

        if (bestTarget) {
          bestTarget.hp -= weapon === "shotgun" ? 2 : 1;
          bestTarget.hitFlash = 0.18;
          if (bestTarget.hp <= 0) {
            bestTarget.alive = false;
            bestTarget.respawnTimer = 6.5;
            player.frags += 1;
            player.grinTimer = 0.9;
            playSound("frag");
            // Spawn cartoon burst particles
            for (let p = 0; p < 8; p++) {
              particles.push({
                x: bestTarget.x + (Math.random() - 0.5) * 0.25,
                y: bestTarget.y + (Math.random() - 0.5) * 0.25,
                z: (Math.random() - 0.5) * 0.4,
                life: 0.45 + Math.random() * 0.25,
                color: p % 2 === 0 ? PAL.gold : PAL.red
              });
            }
            updateHudText();
          }
        }
      }

      function updateHudText() {
        if (onChange) onChange({ frags: player.frags, hp: Math.round(player.hp) });
      }

      // Drawing Helpers — Strict Style Bible Flat Cel Shading + #1B1208 Ink
      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      // Draw 3D Raycasted Doom Scene inside CRT viewport
      function drawDoomViewport(time) {
        ctx.save();
        roundRectPath(SCR.x, SCR.y, SCR.w, SCR.h, SCR.r);
        ctx.clip();

        // Background off state
        ctx.fillStyle = PAL.crtDark;
        ctx.fillRect(SCR.x, SCR.y, SCR.w, SCR.h);

        if (powerAnim <= 0.02) {
          // Subtle glass reflection pill on powered-off CRT
          ctx.fillStyle = "rgba(247, 241, 227, 0.14)";
          ctx.beginPath();
          ctx.moveTo(SCR.x + 28, SCR.y + 18);
          ctx.lineTo(SCR.x + 88, SCR.y + 18);
          ctx.lineTo(SCR.x + 42, SCR.y + 115);
          ctx.lineTo(SCR.x + 14, SCR.y + 115);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          return;
        }

        // CRT power-on / power-off vertical collapse animation
        if (powerAnim < 0.99) {
          const midY = SCR.y + SCR.h / 2;
          const halfH = Math.max(2, (SCR.h / 2) * powerAnim);
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(SCR.x, midY - halfH, SCR.w, halfH * 2);
          ctx.restore();
          return;
        }

        const hudH = 44;
        const viewH = SCR.h - hudH;
        const viewTop = SCR.y;

        // Flat cel ceiling & floor bands (zero gradients!)
        ctx.fillStyle = PAL.ceilDark;
        ctx.fillRect(SCR.x, viewTop, SCR.w, viewH / 2);
        ctx.fillStyle = "#25292E";
        ctx.fillRect(SCR.x, viewTop + viewH / 2 - 22, SCR.w, 22);

        ctx.fillStyle = PAL.floorDark;
        ctx.fillRect(SCR.x, viewTop + viewH / 2, SCR.w, viewH / 2);
        ctx.fillStyle = "#4A4642";
        ctx.fillRect(SCR.x, viewTop + viewH / 2 + 26, SCR.w, viewH / 2 - 26);

        // Raycaster
        const numRays = 101;
        const colW = SCR.w / numRays;
        const fov = Math.PI / 3;
        const zBuffer = new Array(numRays);

        for (let i = 0; i < numRays; i++) {
          const rayAngle = player.angle - fov / 2 + (i / numRays) * fov;
          const sin = Math.sin(rayAngle);
          const cos = Math.cos(rayAngle);

          let dist = 0;
          let hit = 0;
          let side = 0;
          let hitX = 0;
          let hitY = 0;

          // DDA-style fine step
          const step = 0.04;
          while (dist < 14) {
            dist += step;
            const tx = player.x + cos * dist;
            const ty = player.y + sin * dist;
            const mx = Math.floor(tx);
            const my = Math.floor(ty);
            if (mx < 0 || my < 0 || mx >= MAP_W || my >= MAP_H) {
              hit = 1;
              break;
            }
            if (MAP[my][mx] > 0) {
              hit = MAP[my][mx];
              hitX = tx - mx;
              hitY = ty - my;
              const edgeDistX = Math.min(hitX, 1 - hitX);
              const edgeDistY = Math.min(hitY, 1 - hitY);
              side = edgeDistX < edgeDistY ? 1 : 0;
              break;
            }
          }

          const perpDist = Math.max(0.18, dist * Math.cos(rayAngle - player.angle));
          zBuffer[i] = perpDist;

          const wallH = Math.min(viewH * 1.4, (viewH * 0.92) / perpDist);
          const wallTop = viewTop + (viewH - wallH) / 2 + Math.sin(player.bob) * 3;

          // Flat cel wall colors from Style Bible palette
          let baseCol = PAL.wall;
          if (hit === 1) baseCol = side ? PAL.wallShade : PAL.wall;
          else if (hit === 2) baseCol = side ? PAL.trophyWoodShade : PAL.trophyWood;
          else if (hit === 3) baseCol = side ? PAL.redShade : PAL.red;

          const rx = SCR.x + i * colW;
          ctx.fillStyle = baseCol;
          ctx.fillRect(rx, wallTop, colW + 0.8, wallH);

          // Crisp tech-panel trim bands (horizontal stripe + top/bottom ink edge)
          const texU = side ? hitY : hitX;
          if (texU < 0.08 || texU > 0.92) {
            ctx.fillStyle = PAL.ink;
            ctx.fillRect(rx, wallTop, colW + 0.6, wallH);
          } else if (hit === 3 && Math.abs(texU - 0.5) < 0.08) {
            ctx.fillStyle = PAL.gold;
            ctx.fillRect(rx, wallTop + wallH * 0.35, colW + 0.8, wallH * 0.3);
          }

          // Top and bottom cel ink borders
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(rx, wallTop, colW + 0.8, 2.2);
          ctx.fillRect(rx, wallTop + wallH - 2.2, colW + 0.8, 2.2);
        }

        // Collect & depth-sort sprites (enemies + fireballs + burst particles)
        const sprites = [];
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          sprites.push({ kind: "enemy", ref: e, dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) });
        }
        for (const p of projectiles) {
          const dx = p.x - player.x;
          const dy = p.y - player.y;
          sprites.push({ kind: "proj", ref: p, dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) });
        }
        for (const pt of particles) {
          const dx = pt.x - player.x;
          const dy = pt.y - player.y;
          sprites.push({ kind: "part", ref: pt, dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) });
        }
        sprites.sort((a, b) => b.dist - a.dist);

        // Render Sprites
        for (const sp of sprites) {
          const relAngle = normalizeAngle(sp.angle - player.angle);
          if (Math.abs(relAngle) > fov * 0.68) continue;
          const perp = sp.dist * Math.cos(relAngle);
          if (perp < 0.25) continue;

          const screenX = SCR.x + (0.5 + relAngle / fov) * SCR.w;
          const rayIdx = Math.floor(((screenX - SCR.x) / SCR.w) * numRays);
          if (rayIdx >= 0 && rayIdx < numRays && zBuffer[rayIdx] < perp - 0.15) continue;

          const size = Math.min(viewH * 0.85, (viewH * 0.68) / perp);
          const baseY = viewTop + viewH / 2 + size * 0.12 + Math.sin(player.bob) * 3;

          if (sp.kind === "enemy") {
            drawCartoonDemon(screenX, baseY, size, sp.ref, time);
          } else if (sp.kind === "proj") {
            const r = Math.max(5, size * 0.16);
            ctx.beginPath();
            ctx.arc(screenX, baseY - size * 0.18, r, 0, Math.PI * 2);
            ctx.fillStyle = PAL.red;
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = PAL.ink;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(screenX - r * 0.22, baseY - size * 0.18 - r * 0.22, r * 0.45, 0, Math.PI * 2);
            ctx.fillStyle = PAL.gold;
            ctx.fill();
          } else if (sp.kind === "part") {
            const r = Math.max(3, size * 0.1);
            ctx.beginPath();
            ctx.arc(screenX, baseY - size * 0.2 + sp.ref.z * size * 0.3, r, 0, Math.PI * 2);
            ctx.fillStyle = sp.ref.color;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = PAL.ink;
            ctx.stroke();
          }
        }

        // First-Person Cel-Shaded Weapon (Shotgun or Plasma)
        drawWeaponSprite(viewTop, viewH);

        // Hurt screen flash (flat red tint)
        if (player.hurtTimer > 0) {
          ctx.fillStyle = "rgba(200, 62, 55, 0.28)";
          ctx.fillRect(SCR.x, viewTop, SCR.w, viewH);
        }

        // Classic Doom Bottom HUD Bar
        drawDoomHud(SCR.x, SCR.y + viewH, SCR.w, hudH);

        // Optional CRT Scanlines
        if (scanlines) {
          ctx.fillStyle = "rgba(27, 18, 8, 0.16)";
          for (let sy = SCR.y; sy < SCR.y + SCR.h; sy += 4) {
            ctx.fillRect(SCR.x, sy, SCR.w, 1.5);
          }
        }

        // Crisp upper-left glass glare stripe (Style Bible cel reflection)
        ctx.fillStyle = "rgba(247, 241, 227, 0.11)";
        ctx.beginPath();
        ctx.moveTo(SCR.x + 18, SCR.y + 10);
        ctx.lineTo(SCR.x + 64, SCR.y + 10);
        ctx.lineTo(SCR.x + 26, SCR.y + 92);
        ctx.lineTo(SCR.x + 8, SCR.y + 92);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      function drawCartoonDemon(cx, cy, size, enemy, time) {
        const bob = Math.sin(time * 5 + enemy.bobPhase) * (size * 0.05);
        const flash = enemy.hitFlash > 0;
        const lw = Math.max(2, Math.min(3.5, size * 0.04));

        if (enemy.type === "caco") {
          // Floating round horned Cacodemon in Style Bible cel shading
          const r = size * 0.34;
          const y = cy - size * 0.22 + bob;

          // Little horns
          ctx.fillStyle = flash ? PAL.cream : PAL.white;
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(cx - r * 0.72, y - r * 0.45);
          ctx.lineTo(cx - r * 1.05, y - r * 0.98);
          ctx.lineTo(cx - r * 0.35, y - r * 0.78);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(cx + r * 0.72, y - r * 0.45);
          ctx.lineTo(cx + r * 1.05, y - r * 0.98);
          ctx.lineTo(cx + r * 0.35, y - r * 0.78);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Main round body
          ctx.beginPath();
          ctx.arc(cx, y, r, 0, Math.PI * 2);
          ctx.fillStyle = flash ? PAL.cream : PAL.red;
          ctx.fill();

          // Lower-right cel shadow crescent
          if (!flash) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, y, r, 0, Math.PI * 2);
            ctx.clip();
            ctx.beginPath();
            ctx.arc(cx + r * 0.25, y + r * 0.28, r * 0.98, 0, Math.PI * 2);
            ctx.fillStyle = PAL.redShade;
            ctx.fill();
            ctx.restore();
          }

          ctx.beginPath();
          ctx.arc(cx, y, r, 0, Math.PI * 2);
          ctx.stroke();

          // Upper-left cream highlight pill
          ctx.beginPath();
          ctx.ellipse(cx - r * 0.42, y - r * 0.44, r * 0.2, r * 0.1, -0.5, 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();

          // Single big cyclops green/gold eye
          ctx.beginPath();
          ctx.arc(cx, y - r * 0.16, r * 0.28, 0, Math.PI * 2);
          ctx.fillStyle = PAL.gold;
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, y - r * 0.16, r * 0.11, 0, Math.PI * 2);
          ctx.fillStyle = PAL.ink;
          ctx.fill();

          // Wide toothy grin
          ctx.beginPath();
          ctx.arc(cx, y + r * 0.34, r * 0.42, 0.1 * Math.PI, 0.9 * Math.PI);
          ctx.fillStyle = PAL.ink;
          ctx.fill();
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(cx - r * 0.24, y + r * 0.36, r * 0.13, r * 0.16);
          ctx.fillRect(cx + r * 0.11, y + r * 0.36, r * 0.13, r * 0.16);
        } else {
          // Chunky brown cartoon Imp
          const bw = size * 0.46;
          const bh = size * 0.66;
          const x = cx - bw / 2;
          const y = cy - bh * 0.62 + bob;

          // Body
          fillStrokeRR(x, y + bh * 0.22, bw, bh * 0.62, bw * 0.22, flash ? PAL.cream : PAL.trophyWood, lw);
          if (!flash) {
            ctx.fillStyle = PAL.trophyWoodShade;
            ctx.fillRect(cx + bw * 0.08, y + bh * 0.26, bw * 0.36, bh * 0.54);
            roundRectPath(x, y + bh * 0.22, bw, bh * 0.62, bw * 0.22);
            ctx.stroke();
          }

          // Head
          const hr = bw * 0.42;
          const hy = y + bh * 0.18;
          ctx.beginPath();
          ctx.arc(cx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = flash ? PAL.cream : PAL.trophyWood;
          ctx.fill();
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          // Glowing gold eyes
          ctx.fillStyle = PAL.gold;
          ctx.fillRect(cx - hr * 0.45, hy - hr * 0.15, hr * 0.28, hr * 0.22);
          ctx.fillRect(cx + hr * 0.17, hy - hr * 0.15, hr * 0.28, hr * 0.22);

          // Upper-left cream highlight
          ctx.fillStyle = PAL.cream;
          ctx.beginPath();
          ctx.arc(cx - hr * 0.38, hy - hr * 0.42, hr * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      function drawWeaponSprite(viewTop, viewH) {
        const cx = SCR.x + SCR.w / 2 + Math.cos(player.bob * 0.5) * 7;
        const baseY = viewTop + viewH + 6 + Math.abs(Math.sin(player.bob)) * 5 + player.recoil * 18;

        // Muzzle flash (crisp cel star)
        if (player.muzzleTimer > 0) {
          const fy = baseY - (weapon === "shotgun" ? 84 : 74);
          const outerCol = weapon === "shotgun" ? PAL.red : PAL.blue;
          const innerCol = weapon === "shotgun" ? PAL.gold : PAL.cream;

          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            const rad = i % 2 === 0 ? 36 : 16;
            const px = cx + Math.cos(ang) * rad;
            const py = fy + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = outerCol;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, fy, 13, 0, Math.PI * 2);
          ctx.fillStyle = innerCol;
          ctx.fill();
        }

        if (weapon === "shotgun") {
          // Double-barrel cel shotgun
          fillStrokeRR(cx - 18, baseY - 82, 16, 62, 5, PAL.frame, 3.5);
          fillStrokeRR(cx + 2, baseY - 82, 16, 62, 5, PAL.wallShade, 3.5);
          // Barrel highlight
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(cx - 14, baseY - 76, 4, 34);
          // Wood forend
          fillStrokeRR(cx - 24, baseY - 34, 48, 36, 7, PAL.trophyWood, 3.5);
          ctx.fillStyle = PAL.trophyWoodShade;
          ctx.fillRect(cx + 4, baseY - 31, 17, 30);
          roundRectPath(cx - 24, baseY - 34, 48, 36, 7);
          ctx.stroke();
        } else {
          // Chunky 90s Plasma Rifle
          fillStrokeRR(cx - 28, baseY - 74, 56, 76, 10, PAL.frame, 3.5);
          fillStrokeRR(cx - 18, baseY - 64, 36, 22, 5, PAL.blue, 3);
          // Glowing cel coils
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(cx - 12, baseY - 58, 24, 6);
          fillStrokeRR(cx - 12, baseY - 36, 24, 24, 5, PAL.wall, 3);
        }
      }

      function drawDoomHud(x, y, w, h) {
        // Chunky metallic HUD bar
        ctx.fillStyle = PAL.frame;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(x, y, w, 3);

        const panels = [
          { px: x + 8, pw: 74, label: "AMMO", val: String(player.ammo), col: PAL.gold },
          { px: x + 88, pw: 82, label: "HEALTH", val: Math.round(player.hp) + "%", col: PAL.red },
          { px: x + 234, pw: 82, label: "ARMOR", val: player.armor + "%", col: PAL.blue },
          { px: x + 322, pw: 74, label: "FRAGS", val: String(player.frags), col: PAL.cream }
        ];

        for (const p of panels) {
          fillStrokeRR(p.px, y + 6, p.pw, h - 10, 5, "#2B2F35", 2.5);
          ctx.fillStyle = p.col;
          ctx.font = "900 15px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(p.val, p.px + p.pw / 2, y + 23);
          ctx.fillStyle = PAL.white;
          ctx.font = "800 8.5px Inter, sans-serif";
          ctx.fillText(p.label, p.px + p.pw / 2, y + 36);
        }

        // Center Space-Marine Cartoon Portrait Box
        const fx = x + 178;
        const fw = 48;
        fillStrokeRR(fx, y + 5, fw, h - 8, 6, PAL.wallShade, 2.5);
        const fcx = fx + fw / 2;
        const fcy = y + h / 2 + 2;

        // Helmet / Hair
        ctx.beginPath();
        ctx.arc(fcx, fcy - 2, 13, 0, Math.PI * 2);
        ctx.fillStyle = "#E6B89C";
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Buzzcut hair
        ctx.beginPath();
        ctx.arc(fcx, fcy - 6, 12, Math.PI, Math.PI * 2);
        ctx.fillStyle = PAL.woodShade;
        ctx.fill();
        ctx.stroke();

        // Eyes looking around
        const lookX = player.faceLook * 2.5;
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(fcx - 5 + lookX, fcy - 3, 3, 3);
        ctx.fillRect(fcx + 2 + lookX, fcy - 3, 3, 3);

        // Mouth (grin on frag, grit on fire, neutral otherwise)
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (player.grinTimer > 0) {
          ctx.arc(fcx, fcy + 3, 5, 0.1 * Math.PI, 0.9 * Math.PI);
        } else if (player.hurtTimer > 0) {
          ctx.arc(fcx, fcy + 7, 4, 1.1 * Math.PI, 1.9 * Math.PI);
        } else {
          ctx.moveTo(fcx - 4, fcy + 5);
          ctx.lineTo(fcx + 4, fcy + 5);
        }
        ctx.stroke();
      }

      // Draw the 1998 Style PC Hardware & Desk in Trophy Room Style Bible
      function draw1998Setup(time) {
        // 1. Trophy Room Wall Backdrop (flat cel bands, zero gradients)
        // (skipped when drawn inside a locker, which has its own wall)
        if (!TRANSPARENT) {
          ctx.fillStyle = "#24332A";
          ctx.fillRect(0, 0, W, H);
          // Subtle wainscot / cabinet wall stripe
          ctx.fillStyle = "#1D2A22";
          ctx.fillRect(0, 0, W, 385);
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(0, 385, W, 4);
        }

        // 2. Walnut Wooden Desk (Style Bible Shelf Wood + Shelf Wood Shade)
        // (skipped inside a locker: the PC stands on the locker floor)
        if (!TRANSPARENT) {
          ctx.fillStyle = PAL.wood;
          ctx.fillRect(0, 424, W, 166);
          ctx.fillStyle = PAL.woodShade;
          ctx.fillRect(0, 488, W, 102);
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(0, 424, W, 5);
          ctx.fillRect(0, 486, W, 4);
          // Upper-left cream highlight strip on desk edge
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(24, 431, 130, 5);

        }

        // 3. Pair of 1998 Boxy Beige Desktop Speakers (Left & Right)
        drawSpeaker(112, 276, false, time);
        drawSpeaker(768, 276, true, time);

        // 4. Horizontal Desktop PC Case (underneath monitor)
        const pcX = 200;
        const pcY = 382;
        const pcW = 560;
        const pcH = 96;
        fillStrokeRR(pcX, pcY, pcW, pcH, 12, PAL.white, 5);
        // Cel lower-right shadow strip
        ctx.fillStyle = PAL.beigeShade;
        ctx.fillRect(pcX + 6, pcY + pcH - 20, pcW - 12, 16);
        ctx.fillRect(pcX + pcW - 22, pcY + 6, 18, pcH - 12);
        roundRectPath(pcX, pcY, pcW, pcH, 12);
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        // Upper-left specular pill
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(pcX + 16, pcY + 8, 96, 5);

        // Intake vent grille (left side of PC case)
        for (let vx = 0; vx < 6; vx++) {
          fillStrokeRR(pcX + 26 + vx * 14, pcY + 24, 7, 46, 3, PAL.beigeDeep, 2.5);
        }

        // 5.25" CD-ROM Drive Bay
        fillStrokeRR(pcX + 136, pcY + 20, 176, 32, 5, PAL.beigeShade, 3.5);
        fillStrokeRR(pcX + 146, pcY + 29, 124, 12, 3, PAL.white, 2.5);
        // Eject button + tiny green LED
        fillStrokeRR(pcX + 280, pcY + 30, 20, 10, 2, PAL.cream, 2.2);
        ctx.fillStyle = powerOn ? PAL.green : PAL.frame;
        ctx.fillRect(pcX + 152, pcY + 44, 12, 4);

        // 3.5" Floppy Disk Drive
        fillStrokeRR(pcX + 332, pcY + 22, 134, 28, 5, PAL.beigeShade, 3.5);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(pcX + 344, pcY + 33, 92, 6);
        // Blue 3.5" floppy eject button
        fillStrokeRR(pcX + 442, pcY + 30, 16, 12, 2, PAL.blue, 2.2);

        // Turbo / Power Button & LEDs (right side of desktop case)
        fillStrokeRR(pcX + 486, pcY + 22, 46, 26, 5, powerOn ? PAL.green : PAL.red, 3);
        ctx.fillStyle = PAL.cream;
        ctx.font = "900 9px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PWR", pcX + 509, pcY + 39);

        // Power LED & Blinking HDD LED
        ctx.beginPath();
        ctx.arc(pcX + 498, pcY + 64, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = powerOn ? PAL.green : PAL.frame;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        const hddLit = powerOn && (hddBlinkTimer > 0 || Math.sin(time * 16) > 0.72);
        ctx.beginPath();
        ctx.arc(pcX + 520, pcY + 64, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = hddLit ? PAL.gold : PAL.frame;
        ctx.fill();
        ctx.stroke();

        // Retro "98-DX" metal badge plate on PC front
        fillStrokeRR(pcX + 136, pcY + 58, 72, 20, 4, PAL.gold, 2.8);
        ctx.fillStyle = PAL.ink;
        ctx.font = "900 10px Inter, sans-serif";
        ctx.fillText("98-DX", pcX + 172, pcY + 72);

        // 5. Swivel Monitor Neck/Stand
        fillStrokeRR(384, 356, 192, 30, 8, PAL.beigeShade, 4.5);

        // 6. Chunky 1998 CRT Monitor Shell
        const monX = 236;
        const monY = 26;
        const monW = 488;
        const monH = 338;
        fillStrokeRR(monX, monY, monW, monH, 24, PAL.white, 5.5);

        // Cel lower-right shadow bevel on monitor housing
        ctx.save();
        roundRectPath(monX + 3, monY + 3, monW - 6, monH - 6, 21);
        ctx.clip();
        ctx.fillStyle = PAL.beigeShade;
        ctx.fillRect(monX + monW - 26, monY, 26, monH);
        ctx.fillRect(monX, monY + monH - 22, monW, 22);
        ctx.restore();
        roundRectPath(monX, monY, monW, monH, 24);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Crisp upper-left cream specular highlight on monitor top-left corner
        ctx.fillStyle = PAL.cream;
        roundRectPath(monX + 20, monY + 10, 148, 7, 4);
        ctx.fill();

        // Inner recessed CRT bezel
        fillStrokeRR(SCR.x - 14, SCR.y - 14, SCR.w + 28, SCR.h + 28, 18, PAL.beigeDeep, 4);
        // Dark screen border rim
        fillStrokeRR(SCR.x - 4, SCR.y - 4, SCR.w + 8, SCR.h + 8, 15, PAL.ink, 3);

        // Monitor chin controls (power LED + contrast dials + tiny nameplate)
        fillStrokeRR(448, 342, 64, 13, 3, PAL.frame, 2.5);
        // Monitor power LED
        ctx.beginPath();
        ctx.arc(688, 348, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = powerOn ? PAL.green : PAL.red;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        // Little adjustment buttons
        fillStrokeRR(640, 344, 14, 9, 2, PAL.beigeDeep, 2);
        fillStrokeRR(659, 344, 14, 9, 2, PAL.beigeDeep, 2);

        // 7. Render Animated Doom Gameplay inside the CRT!
        drawDoomViewport(time);

        // 8. Chunky Mechanical 1998 Keyboard (in front of PC on desk)
        drawKeyboard();

        // 9. Beige Ball Mouse on Blue Mousepad (right side of desk); not in a locker
        if (!TRANSPARENT) drawMouseAndPad();
      }

      function drawSpeaker(x, y, isRight, time) {
        const w = 80;
        const h = 148;
        fillStrokeRR(x, y, w, h, 10, PAL.white, 4.5);
        ctx.fillStyle = PAL.beigeShade;
        ctx.fillRect(x + w - 14, y + 6, 10, h - 12);
        roundRectPath(x, y, w, h, 10);
        ctx.stroke();

        // Speaker grille
        fillStrokeRR(x + 12, y + 16, w - 24, 86, 6, PAL.frame, 3);
        ctx.fillStyle = PAL.ink;
        for (let sy = y + 26; sy < y + 96; sy += 10) {
          ctx.fillRect(x + 18, sy, w - 36, 3);
        }

        // Volume knob on right speaker
        if (isRight) {
          ctx.beginPath();
          ctx.arc(x + 40, y + 124, 10, 0, Math.PI * 2);
          ctx.fillStyle = PAL.gold;
          ctx.fill();
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(x + 26, y + 124, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = powerOn ? PAL.green : PAL.frame;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }

        // Cel sound waves when Sound is ON & firing
        if (soundOn && powerOn && (player.muzzleTimer > 0 || Math.sin(time * 8) > 0.6)) {
          const sx = isRight ? x + w + 10 : x - 10;
          const dir = isRight ? 1 : -1;
          ctx.strokeStyle = PAL.gold;
          ctx.lineWidth = 3.5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(sx, y + 58, 12, isRight ? -0.6 : Math.PI - 0.6, isRight ? 0.6 : Math.PI + 0.6);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sx + dir * 6, y + 58, 20, isRight ? -0.55 : Math.PI - 0.55, isRight ? 0.55 : Math.PI + 0.55);
          ctx.stroke();
        }
      }

      function drawKeyboard() {
        const kx = 216;
        const ky = 496;
        const kw = 472;
        const kh = 76;

        // Trapezoid chunky beige keyboard base
        ctx.beginPath();
        ctx.moveTo(kx + 18, ky);
        ctx.lineTo(kx + kw - 18, ky);
        ctx.lineTo(kx + kw, ky + kh);
        ctx.lineTo(kx, ky + kh);
        ctx.closePath();
        ctx.fillStyle = PAL.white;
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Bottom front bevel shadow
        ctx.fillStyle = PAL.beigeShade;
        ctx.fillRect(kx + 6, ky + kh - 12, kw - 12, 9);

        // Key rows
        const rows = 4;
        for (let r = 0; r < rows; r++) {
          const ry = ky + 10 + r * 14;
          const cols = r === 3 ? 8 : 14;
          const rowPad = 24 - r * 3;
          const avail = kw - rowPad * 2;
          const step = avail / cols;
          for (let c = 0; c < cols; c++) {
            const isSpace = r === 3 && c >= 2 && c <= 5;
            if (r === 3 && c > 2 && c <= 5) continue;
            const kwKey = isSpace ? step * 4 - 4 : step - 4;
            let fill = PAL.cream;
            if (isSpace && keyPressVisual.fire > 0) fill = PAL.gold;
            if (r === 1 && c === 2 && keyPressVisual.up > 0) fill = PAL.gold;
            fillStrokeRR(kx + rowPad + c * step, ry, kwKey, 10, 2.5, fill, 2);
          }
        }
      }

      function drawMouseAndPad() {
        // Blue mousepad
        fillStrokeRR(720, 498, 128, 72, 10, PAL.blue, 4);
        ctx.fillStyle = PAL.blueShade;
        ctx.fillRect(726, 556, 116, 10);

        // Chunky beige ball mouse
        const mx = 760 + Math.sin(player.angle * 2) * 8;
        const my = 514 + (keyPressVisual.fire > 0 ? 2 : 0);
        fillStrokeRR(mx, my, 46, 54, 18, PAL.white, 4);
        // Mouse buttons seam
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(mx + 4, my + 22);
        ctx.lineTo(mx + 42, my + 22);
        ctx.moveTo(mx + 23, my + 3);
        ctx.lineTo(mx + 23, my + 22);
        ctx.stroke();
        // Left button click flash
        if (keyPressVisual.fire > 0) {
          ctx.fillStyle = PAL.gold;
          ctx.fillRect(mx + 6, my + 6, 15, 14);
        }
      }


      // Simulation Update
      function update(dt, time) {
        // Power animation smooth transition
        const targetPower = powerOn ? 1.0 : 0.0;
        powerAnim += (targetPower - powerAnim) * Math.min(1, dt * 10);

        if (hddBlinkTimer > 0) hddBlinkTimer -= dt;
        if (keyPressVisual.fire > 0) keyPressVisual.fire -= dt;
        if (keyPressVisual.up > 0) keyPressVisual.up -= dt;
        if (player.fireCooldown > 0) player.fireCooldown -= dt;
        if (player.muzzleTimer > 0) player.muzzleTimer -= dt;
        if (player.hurtTimer > 0) player.hurtTimer -= dt;
        if (player.grinTimer > 0) player.grinTimer -= dt;
        if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 4.5);

        // Marine face look timer
        player.faceTimer -= dt;
        if (player.faceTimer <= 0) {
          player.faceTimer = 1.2 + Math.random() * 1.4;
          player.faceLook = Math.floor(Math.random() * 3) - 1;
        }

        if (!powerOn) return;

        // Player movement: Auto Demo OR Manual Keyboard
        let moveSpeed = 0;
        let turnSpeed = 0;

        if (autoDemo) {
          // Check if an alive enemy is visible & close -> aim and shoot!
          let visibleEnemy = null;
          let closestDist = 5.5;
          for (const e of enemies) {
            if (!e.alive) continue;
            const d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < closestDist) {
              // Quick LOS check
              let blocked = false;
              const steps = Math.ceil(d * 5);
              for (let s = 1; s < steps; s++) {
                const t = s / steps;
                if (isWall(player.x + (e.x - player.x) * t, player.y + (e.y - player.y) * t)) {
                  blocked = true;
                  break;
                }
              }
              if (!blocked) {
                visibleEnemy = e;
                closestDist = d;
              }
            }
          }

          if (visibleEnemy) {
            const aimAngle = Math.atan2(visibleEnemy.y - player.y, visibleEnemy.x - player.x);
            const diff = normalizeAngle(aimAngle - player.angle);
            player.angle += Math.max(-dt * 2.6, Math.min(dt * 2.6, diff));
            if (Math.abs(diff) < 0.14) {
              fireWeapon();
            }
            if (closestDist > 2.4) {
              moveSpeed = 1.1;
              keyPressVisual.up = 0.1;
            }
          } else {
            // Patrol waypoints smoothly
            const wp = WAYPOINTS[wpIndex];
            const dx = wp.x - player.x;
            const dy = wp.y - player.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.45) {
              wpIndex = (wpIndex + 1) % WAYPOINTS.length;
            } else {
              const targetA = Math.atan2(dy, dx);
              const diff = normalizeAngle(targetA - player.angle);
              player.angle += Math.max(-dt * 2.2, Math.min(dt * 2.2, diff));
              if (Math.abs(diff) < 0.85) {
                moveSpeed = 1.65;
                keyPressVisual.up = 0.1;
              }
            }
          }
        } else {
          if (keys["ArrowUp"] || keys["KeyW"]) {
            moveSpeed = 2.4;
            keyPressVisual.up = 0.1;
          }
          if (keys["ArrowDown"] || keys["KeyS"]) moveSpeed = -1.8;
          if (keys["ArrowLeft"] || keys["KeyA"]) turnSpeed = -2.3;
          if (keys["ArrowRight"] || keys["KeyD"]) turnSpeed = 2.3;
          if (keys["Space"]) fireWeapon();
          player.angle = normalizeAngle(player.angle + turnSpeed * dt);
        }

        if (moveSpeed !== 0) {
          const nx = player.x + Math.cos(player.angle) * moveSpeed * dt;
          const ny = player.y + Math.sin(player.angle) * moveSpeed * dt;
          const pad = 0.28;
          if (!isWall(nx + Math.sign(Math.cos(player.angle)) * pad, player.y)) player.x = nx;
          if (!isWall(player.x, ny + Math.sign(Math.sin(player.angle)) * pad)) player.y = ny;
          player.bob += dt * 9.5;
        }

        // Update Enemies
        for (const e of enemies) {
          if (e.hitFlash > 0) e.hitFlash -= dt;
          if (!e.alive) {
            e.respawnTimer -= dt;
            if (e.respawnTimer <= 0) {
              e.alive = true;
              e.hp = e.type === "caco" ? 3 : 2;
              e.x = e.homeX;
              e.y = e.homeY;
            }
            continue;
          }
          // Gentle patrol sway
          e.x = e.homeX + Math.sin(time * 0.9 + e.bobPhase) * 0.28;
          e.y = e.homeY + Math.cos(time * 0.7 + e.bobPhase) * 0.22;

          // Occasional fireball attack
          e.attackTimer -= dt;
          const d = Math.hypot(player.x - e.x, player.y - e.y);
          if (e.attackTimer <= 0 && d < 5.5) {
            e.attackTimer = 2.8 + Math.random() * 1.8;
            const ang = Math.atan2(player.y - e.y, player.x - e.x);
            projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(ang) * 2.4,
              vy: Math.sin(ang) * 2.4,
              life: 3.0
            });
          }
        }

        // Update Fireball Projectiles
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          const hitPlayer = Math.hypot(p.x - player.x, p.y - player.y) < 0.35;
          if (hitPlayer) {
            player.hurtTimer = 0.22;
            player.hp = player.hp > 15 ? player.hp - 4 : 100;
            updateHudText();
            projectiles.splice(i, 1);
          } else if (p.life <= 0 || isWall(p.x, p.y)) {
            projectiles.splice(i, 1);
          }
        }

        // Update Burst Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          particles[i].life -= dt;
          particles[i].z -= dt * 0.4;
          if (particles[i].life <= 0) particles.splice(i, 1);
        }
      }

      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        draw1998Setup(performance.now() / 1000);
      }
      function frame(ts) {
        if (!running) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt, ts / 1000);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function onKeyDown(e) {
      if (!keysOn || autoDemo) return;
      keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) !== -1) e.preventDefault();
    }
    function onKeyUp(e) { keys[e.code] = false; }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function toCanvasPoint(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return { x: crop.x + (clientX - r.left) / r.width * crop.w, y: crop.y + (clientY - r.top) / r.height * crop.h };
    }
    return {
      start: function () { if (running) return; running = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return running; },
      // the full view turns the keyboard on (WASD / arrows / space) once Auto Demo is off
      enableKeys: function (on) { keysOn = !!on; if (!on) { for (var k in keys) keys[k] = false; } },
      act: function (name) {
        if (name === 'fire') { if (soundOn) initAudio(); fireWeapon(); return {}; }
        if (name === 'demo') { autoDemo = !autoDemo; return { label: 'Auto Demo: ' + (autoDemo ? 'ON' : 'OFF'), pressed: autoDemo }; }
        if (name === 'weapon') { weapon = weapon === 'shotgun' ? 'plasma' : 'shotgun'; return { label: 'Weapon: ' + (weapon === 'shotgun' ? 'Shotgun' : 'Plasma') }; }
        if (name === 'scanlines') { scanlines = !scanlines; return { label: 'Scanlines: ' + (scanlines ? 'ON' : 'OFF'), pressed: scanlines }; }
        if (name === 'power') { powerOn = !powerOn; if (soundOn) { initAudio(); playSound('power'); } return { label: 'Power: ' + (powerOn ? 'ON' : 'OFF'), pressed: powerOn }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function (clientX, clientY) {          // a click on the screen fires
        var p = toCanvasPoint(clientX, clientY);
        if (soundOn) initAudio();
        fireWeapon();
        if (!running) render();
      },
      counts: function () { return { frags: player.frags, hp: Math.round(player.hp) }; },
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // CRT TV playing NCAA Football 2012 on an Xbox 360 (T Wood's locker)
  // Drawing code: docs/design-handoff/live/ncaa-tv-source.html, unchanged except where marked
  // (no backdrop in a locker, the controller drawn smaller, DOM wiring replaced by the API below).
  // ===========================================================================
  var NCAA_CROP = { x: 80, y: 26, w: 788, h: 514 };    // TV, Xbox and controller (no wall, no stand)
  var NCAA_FULL = { x: 0, y: 0, w: 960, h: 590 };

  function createNcaaTv(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var running = false, raf = 0, lastTs = 0, keysOn = false;
    const W = 960, H = 590;
    const CONTROLLER_SCALE = 0.6;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || NCAA_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        frameDark: "#353B42",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        trophyWood: "#A86434",
        trophyWoodShade: "#78431F",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        whiteShade: "#C7C2B6",
        blue: "#2E6BB0",
        blueShade: "#1E4B7F",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenDark: "#2E6341",
        greenBright: "#58C26A",
        purple: "#6E468F",
        purpleShade: "#4B2E64",
        crtOff: "#1D1B1A"
      };

      const SCR = {
        x: 158,
        y: 78,
        w: 448,
        h: 292,
        r: 20
      };

      // App & Game State
      let autoPlay = true;
      let playType = "pass"; // "pass" | "run"
      let scanlines = true;
      let powerOn = true;
      let powerAnim = 1.0;
      let soundOn = false;
      let audioCtx = null;
      let lastTime = 0;

      // NCAA 2012 Match State
      const game = {
        ecuScore: 21,
        oppScore: 17,
        clockSec: 112, // 1:52 in Q4
        down: 1,
        toGo: 10,
        phase: "presnap", // "presnap" | "dropback" | "air" | "rac" | "td"
        phaseTimer: 0,
        fieldScroll: 0,
        ball: { x: 0.5, y: 0.72, z: 0, sx: 0.5, sy: 0.72, tx: 0.5, ty: 0.35, t: 0 },
        qb: { x: 0.5, y: 0.74 },
        rb: { x: 0.41, y: 0.78 },
        wrLeft: { x: 0.2, y: 0.65 },
        wrRight: { x: 0.8, y: 0.65 },
        te: { x: 0.66, y: 0.66 },
        defenders: [
          { x: 0.22, y: 0.52 },
          { x: 0.78, y: 0.52 },
          { x: 0.5, y: 0.44 },
          { x: 0.38, y: 0.57 },
          { x: 0.62, y: 0.57 }
        ],
        targetWr: "right", // "right" | "left"
        confetti: []
      };

      // Controller button/stick animation state
      const padAnim = {
        stickX: 0,
        stickY: 0,
        btnA: 0,
        btnB: 0,
        btnX: 0,
        btnY: 0
      };

      function resetPlay() {
        game.phase = "presnap";
        game.phaseTimer = 0;
        game.fieldScroll = 0;
        game.qb = { x: 0.5, y: 0.74 };
        game.rb = { x: 0.41, y: 0.79 };
        game.wrLeft = { x: 0.18, y: 0.65 };
        game.wrRight = { x: 0.82, y: 0.65 };
        game.te = { x: 0.66, y: 0.66 };
        game.defenders = [
          { x: 0.21, y: 0.52 },
          { x: 0.79, y: 0.52 },
          { x: 0.5, y: 0.42 },
          { x: 0.39, y: 0.57 },
          { x: 0.61, y: 0.57 }
        ];
        game.ball = { x: 0.5, y: 0.72, z: 0, sx: 0.5, sy: 0.72, tx: 0.5, ty: 0.35, t: 0 };
        game.targetWr = Math.random() > 0.5 ? "right" : "left";
        game.confetti = [];
      }

      // Web Audio API Retro Sports SFX
      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playSound(kind) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        if (kind === "snap") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(190, now);
          osc.frequency.exponentialRampToValueAtTime(90, now + 0.08);
          gain.gain.setValueAtTime(0.18, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.08);
        } else if (kind === "throw") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.14);
        } else if (kind === "td") {
          // Brass-like 3-note stadium horn fanfare
          const notes = [392, 493.88, 587.33];
          notes.forEach((freq, i) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(freq, now + i * 0.1);
            gain.gain.setValueAtTime(0.09, now + i * 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.28);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now + i * 0.1);
            osc.stop(now + i * 0.1 + 0.28);
          });
        } else if (kind === "power") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(powerOn ? 180 : 520, now);
          osc.frequency.exponentialRampToValueAtTime(powerOn ? 520 : 120, now + 0.16);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.16);
        }
      }

      function updateScoreReadout() {
        if (onChange) onChange({ ecu: game.ecuScore, opp: game.oppScore });
      }

      function triggerAction() {
        if (!powerOn) return;
        if (game.phase === "presnap") {
          game.phase = "dropback";
          game.phaseTimer = 0;
          padAnim.btnA = 0.28;
          playSound("snap");
        } else if (game.phase === "dropback" && playType === "pass") {
          launchPass();
        } else if (game.phase === "td") {
          resetPlay();
          padAnim.btnA = 0.25;
        }
      }

      function launchPass() {
        game.phase = "air";
        game.phaseTimer = 0;
        const wr = game.targetWr === "right" ? game.wrRight : game.wrLeft;
        game.ball.sx = game.qb.x;
        game.ball.sy = game.qb.y;
        game.ball.tx = game.targetWr === "right" ? 0.68 : 0.32;
        game.ball.ty = Math.max(0.27, wr.y - 0.14);
        game.ball.t = 0;
        if (game.targetWr === "right") padAnim.btnB = 0.35;
        else padAnim.btnX = 0.35;
        playSound("throw");
      }

      function triggerTouchdown() {
        game.phase = "td";
        game.phaseTimer = 0;
        game.ecuScore += 7;
        padAnim.btnY = 0.45;
        updateScoreReadout();
        playSound("td");
        game.confetti = [];
        const cols = [PAL.purple, PAL.gold, PAL.cream, PAL.blue, PAL.red];
        for (let i = 0; i < 28; i++) {
          game.confetti.push({
            x: SCR.x + 24 + Math.random() * (SCR.w - 48),
            y: SCR.y + 30 + Math.random() * 60,
            vx: (Math.random() - 0.5) * 60,
            vy: 35 + Math.random() * 65,
            size: 5 + Math.random() * 4,
            col: cols[i % cols.length]
          });
        }
      }

      // Drawing Helpers — Strict Style Bible Flat Cel Shading + #1B1208 Ink
      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      // Field coordinate helper (perspective trapezoid projection inside CRT)
      function fieldToScreen(nx, ny) {
        const topY = SCR.y + 62;
        const botY = SCR.y + SCR.h - 32;
        const sy = topY + ny * (botY - topY);
        // Perspective narrowing toward top of field
        const persp = 0.64 + ny * 0.36;
        const cx = SCR.x + SCR.w / 2;
        const sx = cx + (nx - 0.5) * (SCR.w * 0.96) * persp;
        const scale = 0.65 + ny * 0.45;
        return { x: sx, y: sy, scale };
      }

      function drawPlayerSprite(nx, ny, team, hasBall, time, isRunning) {
        const pt = fieldToScreen(nx, ny);
        const s = pt.scale;
        const stride = isRunning ? Math.sin(time * 16 + nx * 10) * 3.5 * s : 0;

        const jersey = team === "ecu" ? PAL.purple : PAL.red;
        const helmet = team === "ecu" ? PAL.gold : PAL.white;

        // Ground shadow oval (flat cel dark green)
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 7 * s, 9 * s, 4 * s, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#20492E";
        ctx.fill();

        // Active player ring (NCAA 12 style circle under user/ball-carrier)
        if (hasBall) {
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 7 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
          ctx.strokeStyle = PAL.gold;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Legs
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 3 * s;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pt.x - 3 * s, pt.y + 1 * s);
        ctx.lineTo(pt.x - 4 * s, pt.y + 7 * s + stride);
        ctx.moveTo(pt.x + 3 * s, pt.y + 1 * s);
        ctx.lineTo(pt.x + 4 * s, pt.y + 7 * s - stride);
        ctx.stroke();

        // Chunky shoulder pads / jersey
        fillStrokeRR(pt.x - 8 * s, pt.y - 10 * s, 16 * s, 13 * s, 4 * s, jersey, 2.2);

        // Helmet
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 14 * s, 6.2 * s, 0, Math.PI * 2);
        ctx.fillStyle = helmet;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Helmet highlight dot
        ctx.beginPath();
        ctx.arc(pt.x - 2 * s, pt.y - 16 * s, 1.8 * s, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // Tucked football if carrying
        if (hasBall && game.phase !== "air") {
          ctx.beginPath();
          ctx.ellipse(pt.x + 7 * s, pt.y - 4 * s, 4.2 * s, 2.6 * s, 0.3, 0, Math.PI * 2);
          ctx.fillStyle = PAL.trophyWood;
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }
      }

      // Draw NCAA Football 2012 Animated Broadcast inside CRT Screen
      function drawNcaaScreen(time) {
        ctx.save();
        roundRectPath(SCR.x, SCR.y, SCR.w, SCR.h, SCR.r);
        ctx.clip();

        ctx.fillStyle = PAL.crtOff;
        ctx.fillRect(SCR.x, SCR.y, SCR.w, SCR.h);

        if (powerAnim <= 0.02) {
          // Subtle glass glare on powered-off CRT
          ctx.fillStyle = "rgba(247, 241, 227, 0.12)";
          ctx.beginPath();
          ctx.moveTo(SCR.x + 32, SCR.y + 18);
          ctx.lineTo(SCR.x + 96, SCR.y + 18);
          ctx.lineTo(SCR.x + 48, SCR.y + 128);
          ctx.lineTo(SCR.x + 16, SCR.y + 128);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          return;
        }

        if (powerAnim < 0.99) {
          const midY = SCR.y + SCR.h / 2;
          const halfH = Math.max(2, (SCR.h / 2) * powerAnim);
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(SCR.x, midY - halfH, SCR.w, halfH * 2);
          ctx.restore();
          return;
        }

        // 1. Stadium Night Sky & Crowded Upper Stands
        ctx.fillStyle = "#1E2B3A";
        ctx.fillRect(SCR.x, SCR.y, SCR.w, 64);

        // Stadium bowl tiers
        ctx.fillStyle = PAL.frame;
        ctx.fillRect(SCR.x, SCR.y + 24, SCR.w, 40);
        // Cheering crowd dots (purple, gold, cream, red)
        const crowdCols = [PAL.purple, PAL.gold, PAL.cream, PAL.blue, PAL.red];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 34; c++) {
            const hop = Math.sin(time * 9 + c * 1.7 + r) > 0.65 ? -2 : 0;
            ctx.fillStyle = crowdCols[(c + r * 3) % crowdCols.length];
            ctx.fillRect(SCR.x + 10 + c * 13, SCR.y + 30 + r * 10 + hop, 7, 5);
          }
        }
        // Stadium wall border
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(SCR.x, SCR.y + 60, SCR.w, 3);

        // Goalpost centered at back of end zone
        const gpx = SCR.x + SCR.w / 2;
        ctx.strokeStyle = PAL.gold;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(gpx, SCR.y + 62);
        ctx.lineTo(gpx, SCR.y + 44);
        ctx.moveTo(gpx - 22, SCR.y + 44);
        ctx.lineTo(gpx + 22, SCR.y + 44);
        ctx.moveTo(gpx - 22, SCR.y + 44);
        ctx.lineTo(gpx - 22, SCR.y + 18);
        ctx.moveTo(gpx + 22, SCR.y + 44);
        ctx.lineTo(gpx + 22, SCR.y + 18);
        ctx.stroke();

        // 2. Lush Alternating Turf Stripes & Purple End Zone
        const fieldTop = SCR.y + 62;
        const fieldH = SCR.h - 62 - 32;
        const scrollPx = (game.fieldScroll * 180) % 48;

        for (let i = -1; i < 8; i++) {
          const sy = fieldTop + i * 32 + scrollPx;
          ctx.fillStyle = i % 2 === 0 ? PAL.green : PAL.greenDark;
          ctx.fillRect(SCR.x, sy, SCR.w, 32);
          // Crisp white yard line
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(SCR.x + 28, sy, SCR.w - 56, 2);
        }

        // Purple End Zone at top of field (slides down smoothly during RAC/TD!)
        const ezHeight = Math.min(92, 34 + game.fieldScroll * 110);
        ctx.fillStyle = PAL.purple;
        ctx.fillRect(SCR.x, fieldTop, SCR.w, ezHeight);
        // End zone gold diagonal accent stripes & goal line
        ctx.fillStyle = PAL.gold;
        ctx.font = "900 18px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PIRATES", SCR.x + SCR.w / 2, fieldTop + ezHeight * 0.65);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(SCR.x, fieldTop + ezHeight, SCR.w, 4);

        // White sidelines with perspective slant
        ctx.fillStyle = PAL.cream;
        ctx.beginPath();
        ctx.moveTo(SCR.x, fieldTop);
        ctx.lineTo(SCR.x + 44, fieldTop);
        ctx.lineTo(SCR.x + 8, SCR.y + SCR.h - 32);
        ctx.lineTo(SCR.x, SCR.y + SCR.h - 32);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(SCR.x + SCR.w, fieldTop);
        ctx.lineTo(SCR.x + SCR.w - 44, fieldTop);
        ctx.lineTo(SCR.x + SCR.w - 8, SCR.y + SCR.h - 32);
        ctx.lineTo(SCR.x + SCR.w, SCR.y + SCR.h - 32);
        ctx.closePath();
        ctx.fill();

        // Line of scrimmage (blue) & First-down line (gold)
        const losPt = fieldToScreen(0.5, 0.65);
        const fdPt = fieldToScreen(0.5, 0.42);
        ctx.fillStyle = PAL.blue;
        ctx.fillRect(SCR.x + 22, losPt.y, SCR.w - 44, 3);
        ctx.fillStyle = PAL.gold;
        ctx.fillRect(SCR.x + 32, fdPt.y, SCR.w - 64, 3);

        // 3. Pre-Snap NCAA 12 Route Art Overlay (arrows + receiver button icons!)
        if (game.phase === "presnap") {
          drawRouteArrow(game.wrRight.x, game.wrRight.y, 0.72, 0.25, PAL.red, "B");
          drawRouteArrow(game.wrLeft.x, game.wrLeft.y, 0.3, 0.28, PAL.blue, "X");
          if (playType === "run") {
            drawRouteArrow(game.rb.x, game.rb.y, 0.72, 0.48, PAL.gold, "A");
          } else {
            drawRouteArrow(game.te.x, game.te.y, 0.56, 0.44, PAL.gold, "Y");
          }
        }

        // 4. Offensive Linemen (5 chunky purple linemen at LOS)
        const lineRunning = game.phase !== "presnap";
        for (let ol = -2; ol <= 2; ol++) {
          const lx = 0.5 + ol * 0.065;
          const ly = 0.65 + (lineRunning ? -0.02 : 0);
          drawPlayerSprite(lx, ly, "ecu", false, time, lineRunning);
        }

        // Defenders
        for (const d of game.defenders) {
          drawPlayerSprite(d.x, d.y, "opp", false, time, lineRunning);
        }

        // Skill Players
        const qbHasBall = game.phase === "presnap" || (game.phase === "dropback" && playType === "pass");
        const rbHasBall = playType === "run" && (game.phase === "dropback" || game.phase === "rac" || game.phase === "td");
        const wrRightHas = playType === "pass" && game.targetWr === "right" && (game.phase === "rac" || game.phase === "td");
        const wrLeftHas = playType === "pass" && game.targetWr === "left" && (game.phase === "rac" || game.phase === "td");

        drawPlayerSprite(game.wrLeft.x, game.wrLeft.y, "ecu", wrLeftHas, time, lineRunning);
        drawPlayerSprite(game.wrRight.x, game.wrRight.y, "ecu", wrRightHas, time, lineRunning);
        drawPlayerSprite(game.te.x, game.te.y, "ecu", false, time, lineRunning);
        drawPlayerSprite(game.rb.x, game.rb.y, "ecu", rbHasBall, time, lineRunning);
        drawPlayerSprite(game.qb.x, game.qb.y, "ecu", qbHasBall, time, lineRunning);

        // 5. Spiraling Football in Flight
        if (game.phase === "air") {
          const bpt = fieldToScreen(game.ball.x, game.ball.y);
          // Turf shadow
          ctx.beginPath();
          ctx.ellipse(bpt.x, bpt.y + 6, 7, 3, 0, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(27, 18, 8, 0.35)";
          ctx.fill();
          // Football elevated by arc z
          const by = bpt.y - game.ball.z * 58;
          ctx.save();
          ctx.translate(bpt.x, by);
          ctx.rotate(-0.4 + game.ball.t * 0.8);
          ctx.beginPath();
          ctx.ellipse(0, 0, 8, 4.8, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.trophyWood;
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          // White laces
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(-3, -1.2, 6, 2.2);
          ctx.restore();
        }

        // 6. TOUCHDOWN! Celebration Banner & Confetti
        if (game.phase === "td") {
          for (const cf of game.confetti) {
            ctx.fillStyle = cf.col;
            ctx.fillRect(cf.x, cf.y, cf.size, cf.size);
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = PAL.ink;
            ctx.strokeRect(cf.x, cf.y, cf.size, cf.size);
          }
          fillStrokeRR(SCR.x + 68, SCR.y + 114, SCR.w - 136, 56, 10, PAL.purple, 4);
          ctx.fillStyle = PAL.gold;
          ctx.font = "900 28px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("TOUCHDOWN!", SCR.x + SCR.w / 2, SCR.y + 151);
        }

        // 7. Classic NCAA Football 12 Bottom Broadcast Scorebug
        const sbY = SCR.y + SCR.h - 32;
        ctx.fillStyle = "#23282E";
        ctx.fillRect(SCR.x, sbY, SCR.w, 32);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(SCR.x, sbY, SCR.w, 3);

        // NCAA 12 Badge
        fillStrokeRR(SCR.x + 8, sbY + 5, 62, 22, 4, PAL.blue, 2);
        ctx.fillStyle = PAL.cream;
        ctx.font = "900 10px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("NCAA 12", SCR.x + 39, sbY + 19);

        // ECU Score Box
        fillStrokeRR(SCR.x + 78, sbY + 5, 92, 22, 4, PAL.purple, 2);
        ctx.fillStyle = PAL.gold;
        ctx.font = "900 12px Inter, sans-serif";
        ctx.fillText("ECU  " + game.ecuScore, SCR.x + 124, sbY + 20);

        // OPP Score Box
        fillStrokeRR(SCR.x + 176, sbY + 5, 92, 22, 4, PAL.red, 2);
        ctx.fillStyle = PAL.cream;
        ctx.fillText("OPP  " + game.oppScore, SCR.x + 222, sbY + 20);

        // Clock & Down/Distance
        const mins = Math.floor(game.clockSec / 60);
        const secs = String(Math.floor(game.clockSec % 60)).padStart(2, "0");
        ctx.fillStyle = PAL.cream;
        ctx.font = "800 11.5px Inter, sans-serif";
        ctx.fillText("4TH  " + mins + ":" + secs, SCR.x + 318, sbY + 20);

        fillStrokeRR(SCR.x + 368, sbY + 5, 72, 22, 4, PAL.gold, 2);
        ctx.fillStyle = PAL.ink;
        ctx.font = "900 10.5px Inter, sans-serif";
        ctx.fillText("1ST & 10", SCR.x + 404, sbY + 20);

        // Optional CRT Scanlines
        if (scanlines) {
          ctx.fillStyle = "rgba(27, 18, 8, 0.14)";
          for (let sy = SCR.y; sy < SCR.y + SCR.h; sy += 4) {
            ctx.fillRect(SCR.x, sy, SCR.w, 1.4);
          }
        }

        // Crisp upper-left CRT glass reflection pill
        ctx.fillStyle = "rgba(247, 241, 227, 0.11)";
        ctx.beginPath();
        ctx.moveTo(SCR.x + 20, SCR.y + 10);
        ctx.lineTo(SCR.x + 70, SCR.y + 10);
        ctx.lineTo(SCR.x + 28, SCR.y + 98);
        ctx.lineTo(SCR.x + 10, SCR.y + 98);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      function drawRouteArrow(x1, y1, x2, y2, color, btnLabel) {
        const p1 = fieldToScreen(x1, y1);
        const p2 = fieldToScreen(x2, y2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y - 6);
        ctx.quadraticCurveTo(p1.x, (p1.y + p2.y) / 2, p2.x, p2.y);
        ctx.stroke();

        // Arrowhead circle with Xbox button letter
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.fillStyle = color === PAL.gold ? PAL.ink : PAL.cream;
        ctx.font = "900 10px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(btnLabel, p2.x, p2.y + 3.5);
      }

      function drawLivingRoomSetup(time) {
        // 1-2. Trophy Room wall and walnut entertainment stand (skipped inside a locker, which has its own wall and floor)
        if (!TRANSPARENT) {
          ctx.fillStyle = "#24332A";
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = "#1D2A22";
          ctx.fillRect(0, 0, W, 412);
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(0, 412, W, 4);
          ctx.fillStyle = PAL.wood;
          ctx.fillRect(0, 434, W, 156);
          ctx.fillStyle = PAL.woodShade;
          ctx.fillRect(0, 496, W, 94);
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(0, 434, W, 5);
          ctx.fillRect(0, 494, W, 4);
          // Upper-left specular highlight on stand
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(24, 441, 138, 5);
        }

        // 3. Chunky Retro CRT TV (left-center)
        const tvX = 88;
        const tvY = 38;
        const tvW = 588;
        const tvH = 408;

        // TV Base Stand
        fillStrokeRR(tvX + 64, tvY + tvH - 12, tvW - 128, 22, 6, PAL.frameDark, 4.5);

        // Main CRT TV Housing (dark slate #4B525A with cel lower-right shade)
        fillStrokeRR(tvX, tvY, tvW, tvH, 24, PAL.frame, 5.5);
        ctx.save();
        roundRectPath(tvX + 3, tvY + 3, tvW - 6, tvH - 6, 21);
        ctx.clip();
        ctx.fillStyle = PAL.frameDark;
        ctx.fillRect(tvX + tvW - 28, tvY, 28, tvH);
        ctx.fillRect(tvX, tvY + tvH - 28, tvW, 28);
        ctx.restore();
        roundRectPath(tvX, tvY, tvW, tvH, 24);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Crisp upper-left cream highlight pill on CRT TV top
        ctx.fillStyle = PAL.cream;
        roundRectPath(tvX + 24, tvY + 10, 156, 6, 3);
        ctx.fill();

        // Left & Right Built-in TV Speaker Grilles
        drawTvSpeakerGrille(tvX + 18, tvY + 96, 36, 226);
        drawTvSpeakerGrille(tvX + tvW - 54, tvY + 96, 36, 226);

        // Inner Recessed Curved CRT Screen Bezel
        fillStrokeRR(SCR.x - 12, SCR.y - 12, SCR.w + 24, SCR.h + 24, 24, PAL.frameDark, 4);
        fillStrokeRR(SCR.x - 4, SCR.y - 4, SCR.w + 8, SCR.h + 8, 21, PAL.ink, 3);

        // Front TV Chin: Brand Plate, AV RCA Inputs (Yellow/White/Red), Buttons & Power LED
        fillStrokeRR(tvX + tvW / 2 - 42, tvY + tvH - 42, 84, 18, 4, PAL.wall, 2.8);
        ctx.fillStyle = PAL.ink;
        ctx.font = "900 10px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("TRINITRON", tvX + tvW / 2, tvY + tvH - 29);

        // Front RCA AV Jacks (Yellow Video, White Audio L, Red Audio R)
        const rcaY = tvY + tvH - 33;
        drawRcaJack(tvX + 92, rcaY, PAL.gold);
        drawRcaJack(tvX + 114, rcaY, PAL.white);
        drawRcaJack(tvX + 136, rcaY, PAL.red);

        // Channel/Vol buttons + Power LED on right chin
        for (let b = 0; b < 3; b++) {
          fillStrokeRR(tvX + tvW - 168 + b * 24, tvY + tvH - 39, 16, 11, 3, PAL.wallShade, 2.2);
        }
        ctx.beginPath();
        ctx.arc(tvX + tvW - 82, tvY + tvH - 33, 6, 0, Math.PI * 2);
        ctx.fillStyle = powerOn ? PAL.greenBright : PAL.red;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // 4. Render Live NCAA Football 2012 Gameplay inside CRT!
        drawNcaaScreen(time);

        // 5. Standing White Xbox 360 Console (right of CRT TV)
        drawXbox360(728, 126, time);

        // 6. One Wireless Xbox 360 Controller (front center-right on walnut stand)
        drawXbox360Controller(488, 468);
      }

      function drawTvSpeakerGrille(x, y, w, h) {
        fillStrokeRR(x, y, w, h, 8, PAL.frameDark, 3);
        ctx.fillStyle = PAL.ink;
        for (let sy = y + 12; sy < y + h - 8; sy += 10) {
          ctx.fillRect(x + 6, sy, w - 12, 3.2);
        }
      }

      function drawRcaJack(cx, cy, color) {
        ctx.beginPath();
        ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();
      }

      function drawXbox360(x, y, time) {
        const w = 132;
        const h = 324;

        // Top Hard Drive Cap (classic silver/gray beveled Xbox 360 HDD attachment)
        fillStrokeRR(x + 12, y - 16, w - 24, 24, 8, PAL.wall, 4.5);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(x + 22, y - 11, 40, 4);

        // Iconic Concave-Waist White Xbox 360 Body
        ctx.beginPath();
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + w - 8, y);
        ctx.quadraticCurveTo(x + w - 18, y + h / 2, x + w - 6, y + h);
        ctx.lineTo(x + 6, y + h);
        ctx.quadraticCurveTo(x + 18, y + h / 2, x + 8, y);
        ctx.closePath();
        ctx.fillStyle = PAL.white;
        ctx.fill();

        // Lower-right cel shadow strip clipped to body
        ctx.save();
        ctx.clip();
        ctx.fillStyle = PAL.whiteShade;
        ctx.fillRect(x + w - 30, y, 30, h);
        ctx.fillRect(x, y + h - 18, w, 18);
        ctx.restore();

        // Re-stroke bold #1B1208 outline
        ctx.beginPath();
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + w - 8, y);
        ctx.quadraticCurveTo(x + w - 18, y + h / 2, x + w - 6, y + h);
        ctx.lineTo(x + 6, y + h);
        ctx.quadraticCurveTo(x + 18, y + h / 2, x + 8, y);
        ctx.closePath();
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Crisp upper-left specular highlight
        ctx.fillStyle = PAL.cream;
        roundRectPath(x + 16, y + 10, 10, 86, 5);
        ctx.fill();

        // Silver/Chrome Disc Drive Bezel (vertical slot on left side of faceplate)
        fillStrokeRR(x + 24, y + 26, 26, 136, 6, PAL.wall, 3.2);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(x + 28, y + 32, 6, 52);
        // Eject button
        fillStrokeRR(x + 54, y + 138, 12, 22, 3, PAL.wallShade, 2.2);

        // Two horizontal Memory Unit slots
        fillStrokeRR(x + 24, y + 178, 36, 11, 3, PAL.whiteShade, 2.5);
        fillStrokeRR(x + 68, y + 178, 36, 11, 3, PAL.whiteShade, 2.5);

        // Iconic Xbox 360 Ring of Light Power Button!
        const rcx = x + w / 2 + 2;
        const rcy = y + 244;
        // Outer recessed silver ring
        ctx.beginPath();
        ctx.arc(rcx, rcy, 26, 0, Math.PI * 2);
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Ring of Light 4 Quadrants (Player 1 top-left quadrant glowing bright green!)
        const pulse = powerOn ? (0.85 + Math.sin(time * 4) * 0.15) : 0;
        ctx.beginPath();
        ctx.arc(rcx, rcy, 19, Math.PI, Math.PI * 1.5);
        ctx.lineWidth = 6.5;
        ctx.strokeStyle = powerOn ? PAL.greenBright : PAL.frameDark;
        ctx.stroke();

        // Subtle dim ring for other 3 quadrants
        ctx.beginPath();
        ctx.arc(rcx, rcy, 19, -Math.PI * 0.5, Math.PI);
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.frame;
        ctx.stroke();

        // Center silver power button
        ctx.beginPath();
        ctx.arc(rcx, rcy, 12, 0, Math.PI * 2);
        ctx.fillStyle = pulse > 0 ? PAL.cream : PAL.whiteShade;
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Power icon inside center button
        ctx.strokeStyle = powerOn ? PAL.green : PAL.frame;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(rcx, rcy, 5.5, -Math.PI * 0.25, Math.PI * 1.25);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(rcx, rcy - 7);
        ctx.lineTo(rcx, rcy - 1);
        ctx.stroke();

        // Bottom IR receiver & USB flap
        fillStrokeRR(x + 28, y + 292, 74, 14, 4, PAL.whiteShade, 2.5);
      }

      function drawXbox360Controller(cx, cy) {
        // Ergonomic One Xbox 360 Wireless Controller (drawn smaller than the prototype so the whole scene fits a locker)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(CONTROLLER_SCALE, CONTROLLER_SCALE);

        // Subtle desk shadow under controller
        ctx.beginPath();
        ctx.ellipse(0, 72, 92, 16, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.3)";
        ctx.fill();

        // Left & Right Shoulder Bumpers (LB / RB)
        fillStrokeRR(-78, -8, 44, 18, 7, PAL.wall, 3.8);
        fillStrokeRR(34, -8, 44, 18, 7, PAL.wall, 3.8);

        // Main Sculpted White Controller Shell
        ctx.beginPath();
        ctx.moveTo(-66, 0);
        ctx.quadraticCurveTo(0, -10, 66, 0);
        ctx.quadraticCurveTo(96, 6, 102, 56);
        ctx.quadraticCurveTo(106, 98, 76, 102);
        ctx.quadraticCurveTo(56, 104, 42, 68);
        ctx.quadraticCurveTo(0, 58, -42, 68);
        ctx.quadraticCurveTo(-56, 104, -76, 102);
        ctx.quadraticCurveTo(-106, 98, -102, 56);
        ctx.quadraticCurveTo(-96, 6, -66, 0);
        ctx.closePath();
        ctx.fillStyle = PAL.white;
        ctx.fill();

        // Cel lower-right shadow clipped to controller shell
        ctx.save();
        ctx.clip();
        ctx.fillStyle = PAL.whiteShade;
        ctx.fillRect(-110, 52, 220, 60);
        ctx.fillRect(58, -10, 60, 120);
        ctx.restore();

        // Re-stroke #1B1208 outline
        ctx.lineWidth = 4.8;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Upper-left cream highlight
        ctx.fillStyle = PAL.cream;
        roundRectPath(-64, 5, 42, 6, 3);
        ctx.fill();

        // Center Xbox Guide Button (glowing green P1 ring!)
        ctx.beginPath();
        ctx.arc(0, 22, 14, 0, Math.PI * 2);
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 22, 10, Math.PI, Math.PI * 1.5);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = powerOn ? PAL.greenBright : PAL.frameDark;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 22, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Back & Start small buttons
        fillStrokeRR(-28, 19, 10, 7, 3, PAL.wall, 2);
        fillStrokeRR(18, 19, 10, 7, 3, PAL.wall, 2);

        // Left Analog Stick (tilts with live gameplay!)
        const lsx = -56 + padAnim.stickX * 5;
        const lsy = 26 + padAnim.stickY * 4;
        ctx.beginPath();
        ctx.arc(-56, 26, 15, 0, Math.PI * 2);
        ctx.fillStyle = PAL.frameDark;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(lsx, lsy, 11.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.stroke();

        // D-Pad (lower-left)
        ctx.beginPath();
        ctx.arc(-28, 48, 13, 0, Math.PI * 2);
        ctx.fillStyle = PAL.frame;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.fillStyle = PAL.wall;
        ctx.fillRect(-31, 39, 6, 18);
        ctx.fillRect(-37, 45, 18, 6);

        // Right Analog Stick (lower-right)
        ctx.beginPath();
        ctx.arc(28, 48, 13, 0, Math.PI * 2);
        ctx.fillStyle = PAL.frameDark;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(28, 48, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.stroke();

        // Iconic Xbox 360 ABXY Face Buttons (light up when pressed!)
        drawFaceBtn(56, 39, PAL.green, "A", padAnim.btnA > 0);
        drawFaceBtn(70, 26, PAL.red, "B", padAnim.btnB > 0);
        drawFaceBtn(42, 26, PAL.blue, "X", padAnim.btnX > 0);
        drawFaceBtn(56, 13, PAL.gold, "Y", padAnim.btnY > 0);

        ctx.restore();
      }

      function drawFaceBtn(x, y, col, label, lit) {
        ctx.beginPath();
        ctx.arc(x, y, lit ? 8.2 : 7, 0, Math.PI * 2);
        ctx.fillStyle = lit ? PAL.cream : col;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.fillStyle = lit ? PAL.ink : (col === PAL.gold ? PAL.ink : PAL.cream);
        ctx.font = "900 8px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, x, y + 3);
      }

      // Simulation Update
      function update(dt) {
        const targetPower = powerOn ? 1.0 : 0.0;
        powerAnim += (targetPower - powerAnim) * Math.min(1, dt * 10);

        if (padAnim.btnA > 0) padAnim.btnA -= dt;
        if (padAnim.btnB > 0) padAnim.btnB -= dt;
        if (padAnim.btnX > 0) padAnim.btnX -= dt;
        if (padAnim.btnY > 0) padAnim.btnY -= dt;

        if (!powerOn) return;

        game.phaseTimer += dt;

        if (game.phase === "presnap") {
          padAnim.stickX *= 0.85;
          padAnim.stickY *= 0.85;
          if (autoPlay && game.phaseTimer > 1.35) {
            triggerAction();
          }
        } else if (game.phase === "dropback") {
          game.clockSec = Math.max(12, game.clockSec - dt);
          if (playType === "pass") {
            // QB drops back, receivers sprint routes
            game.qb.y = Math.min(0.84, game.qb.y + dt * 0.14);
            game.wrRight.y = Math.max(0.24, game.wrRight.y - dt * 0.34);
            game.wrRight.x = Math.max(0.66, game.wrRight.x - dt * 0.12);
            game.wrLeft.y = Math.max(0.24, game.wrLeft.y - dt * 0.34);
            game.wrLeft.x = Math.min(0.34, game.wrLeft.x + dt * 0.12);
            game.te.y = Math.max(0.42, game.te.y - dt * 0.22);
            game.defenders[0].y = Math.max(0.28, game.defenders[0].y - dt * 0.25);
            game.defenders[1].y = Math.max(0.28, game.defenders[1].y - dt * 0.25);
            game.defenders[3].y += dt * 0.08;
            game.defenders[4].y += dt * 0.08;

            padAnim.stickX = game.targetWr === "right" ? 0.6 : -0.6;
            padAnim.stickY = 0.7;

            if (autoPlay && game.phaseTimer > 0.95) {
              launchPass();
            }
          } else {
            // Sweep Run Play! RB takes handoff and sprints up the right sideline
            game.rb.x = Math.min(0.76, game.rb.x + dt * 0.38);
            game.rb.y = Math.max(0.35, game.rb.y - dt * 0.28);
            game.fieldScroll += dt * 0.28;
            game.defenders.forEach((d) => {
              d.x += (game.rb.x - d.x) * dt * 1.1;
              d.y += (game.rb.y - d.y) * dt * 0.9;
            });
            padAnim.stickX = 0.85;
            padAnim.stickY = -0.8;
            if (game.phaseTimer > 1.8) {
              triggerTouchdown();
            }
          }
        } else if (game.phase === "air") {
          game.clockSec = Math.max(12, game.clockSec - dt);
          game.ball.t = Math.min(1, game.ball.t + dt * 1.55);
          const t = game.ball.t;
          game.ball.x = game.ball.sx + (game.ball.tx - game.ball.sx) * t;
          game.ball.y = game.ball.sy + (game.ball.ty - game.ball.sy) * t;
          game.ball.z = Math.sin(t * Math.PI);

          // Target WR converges on landing spot
          const wr = game.targetWr === "right" ? game.wrRight : game.wrLeft;
          wr.x += (game.ball.tx - wr.x) * dt * 5;
          wr.y += (game.ball.ty - wr.y) * dt * 5;
          game.fieldScroll += dt * 0.16;

          if (t >= 1) {
            game.phase = "rac";
            game.phaseTimer = 0;
          }
        } else if (game.phase === "rac") {
          game.clockSec = Math.max(12, game.clockSec - dt);
          const wr = game.targetWr === "right" ? game.wrRight : game.wrLeft;
          wr.y = Math.max(0.14, wr.y - dt * 0.22);
          game.fieldScroll += dt * 0.34;
          padAnim.stickX = 0;
          padAnim.stickY = -1.0;

          // Defenders chase from behind
          game.defenders.forEach((d) => {
            d.x += (wr.x - d.x) * dt * 0.9;
            d.y = Math.min(0.88, d.y + dt * 0.12);
          });

          if (game.phaseTimer > 1.25) {
            triggerTouchdown();
          }
        } else if (game.phase === "td") {
          padAnim.stickX = 0;
          padAnim.stickY = 0;
          for (const cf of game.confetti) {
            cf.x += cf.vx * dt;
            cf.y += cf.vy * dt;
          }
          if (autoPlay && game.phaseTimer > 2.2) {
            // Alternate pass and run automatically for variety
            resetPlay();
          }
        }
      }

      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawLivingRoomSetup(performance.now() / 1000);
      }
      function frame(ts) {
        if (!running) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      if (soundOn) initAudio();
      triggerAction();
    }
    window.addEventListener('keydown', onKeyDown);

    return {
      start: function () { if (running) return; running = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return running; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) {
        if (name === 'snap') { if (soundOn) initAudio(); triggerAction(); return {}; }
        if (name === 'play') { playType = playType === 'pass' ? 'run' : 'pass'; resetPlay(); return { label: 'Play: ' + (playType === 'pass' ? 'Deep Pass' : 'Sweep Run') }; }
        if (name === 'auto') { autoPlay = !autoPlay; return { label: 'Auto Play: ' + (autoPlay ? 'ON' : 'OFF'), pressed: autoPlay }; }
        if (name === 'scanlines') { scanlines = !scanlines; return { label: 'Scanlines: ' + (scanlines ? 'ON' : 'OFF'), pressed: scanlines }; }
        if (name === 'power') { powerOn = !powerOn; if (soundOn) { initAudio(); playSound('power'); } return { label: 'Power: ' + (powerOn ? 'ON' : 'OFF'), pressed: powerOn }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); triggerAction(); if (!running) render(); },   // a click on the TV snaps / passes
      counts: function () { return { ecu: game.ecuScore, opp: game.oppScore }; },
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // CRT TV and DVD player cycling through five DVDs (Potter's locker)
  // Drawing code: docs/design-handoff/live/dvd-tv-source.html, unchanged except where marked
  // (no backdrop or stand in a locker, the DVD stack loaded from a file, DOM wiring replaced by the API below).
  // ===========================================================================
  var DVDTV_CROP = { x: 40, y: 66, w: 904, h: 458 };   // TV, player and DVD stack (no wall, no stand, no remote)
  var DVDTV_FULL = { x: 0, y: 0, w: 960, h: 590 };
  var STACK_SRC = 'img/trophy-case/live/dvd-stack.webp';
  var STACK_BOX = [594, 184.6, 344, 333.4];            // where the stack is drawn; bottom edge on the stand (tools/build_dvd_stack.py)

  function createDvdTv(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var running = false, raf = 0, lastTs = 0, keysOn = false;
    const W = 960, H = 590;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || DVDTV_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        frameDark: "#353B42",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        trophyWood: "#A86434",
        trophyWoodShade: "#78431F",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        blue: "#2E6BB0",
        blueLight: "#6BB8E8",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenBright: "#7AC142",
        purple: "#6E468F",
        crtOff: "#1D1B1A"
      };

      // CRT TV Inner Screen Viewport
      const SCR = {
        x: 112,
        y: 72,
        w: 406,
        h: 266,
        r: 18
      };

      // The DVD stack is a sprite (img/trophy-case/live/dvd-stack.webp) rather than an inline data URI.
      const dvdStackImg = new Image();
      let dvdStackLoaded = false;
      dvdStackImg.onload = function () { dvdStackLoaded = true; if (!running && ctx) render(); };
      dvdStackImg.src = STACK_SRC;

      const MOVIES = [
        { id: "joedirt", title: "JOE DIRT", badgeCol: PAL.gold, textCol: PAL.ink, ch: "CH 03" },
        { id: "rounders", title: "ROUNDERS", badgeCol: PAL.green, textCol: PAL.cream, ch: "CH 03" },
        { id: "zoolander", title: "ZOOLANDER", badgeCol: PAL.greenBright, textCol: PAL.ink, ch: "CH 03" },
        { id: "austin", title: "AUSTIN POWERS", badgeCol: PAL.blue, textCol: PAL.cream, ch: "CH 03" },
        { id: "getrich", title: "GET RICH OR DIE TRYIN'", badgeCol: PAL.red, textCol: PAL.cream, ch: "CH 03" }
      ];

      let movieIdx = 0;
      let movieTimer = 0;
      let playElapsed = 42; // DVD timecode seconds
      let isPlaying = true;
      let autoCycle = true;
      let scanlines = true;
      let powerOn = true;
      let powerAnim = 1.0;
      let transitionTimer = 0; // >0 shows brief DVD disc load / static wipe
      let trayOpenAnim = 0;
      let soundOn = false;
      let audioCtx = null;
      let lastTime = 0;

      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playSound(kind) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        if (kind === "swap") {
          // DVD tray click + soft ascending chime
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(260, now);
          osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.16);
        } else if (kind === "power") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(powerOn ? 160 : 480, now);
          osc.frequency.exponentialRampToValueAtTime(powerOn ? 480 : 100, now + 0.15);
          gain.gain.setValueAtTime(0.11, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.15);
        }
      }

      function updateReadout() {
        const m = MOVIES[movieIdx];
        if (onChange) onChange({ idx: movieIdx + 1, total: MOVIES.length, title: m.title });
      }

      function nextMovie() {
        if (!powerOn) return;
        movieIdx = (movieIdx + 1) % MOVIES.length;
        movieTimer = 0;
        playElapsed = 12 + movieIdx * 23;
        transitionTimer = 0.72;
        trayOpenAnim = 1.0;
        updateReadout();
        playSound("swap");
      }

      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      // === 5 Animated Cel-Shaded Movie Mini-Scenes Inside the CRT Screen ===
      function drawMovieScene(movieId, t) {
        const sx = SCR.x;
        const sy = SCR.y;
        const sw = SCR.w;
        const sh = SCR.h;

        if (movieId === "joedirt") {
          // Sunny desert sky, scrolling clouds, turquoise camper trailer, cacti, cartoon mop guy & dog!
          ctx.fillStyle = PAL.blueLight;
          ctx.fillRect(sx, sy, sw, sh * 0.56);

          // Fluffy cel clouds
          ctx.fillStyle = PAL.cream;
          const cx1 = sx + ((t * 24) % (sw + 100)) - 50;
          const cx2 = sx + ((t * 18 + 210) % (sw + 100)) - 50;
          roundRectPath(cx1, sy + 28, 76, 20, 10);
          ctx.fill();
          roundRectPath(cx2, sy + 52, 62, 16, 8);
          ctx.fill();

          // Desert mesas & sand
          ctx.fillStyle = PAL.trophyWood;
          ctx.beginPath();
          ctx.moveTo(sx, sy + sh * 0.56);
          ctx.lineTo(sx + 65, sy + sh * 0.42);
          ctx.lineTo(sx + 140, sy + sh * 0.42);
          ctx.lineTo(sx + 185, sy + sh * 0.56);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = "#DFC086";
          ctx.fillRect(sx, sy + sh * 0.56, sw, sh * 0.44);
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(sx, sy + sh * 0.56, sw, 3);

          // Turquoise Camper Trailer on right
          const tx = sx + 255;
          const ty = sy + 114;
          fillStrokeRR(tx, ty, 112, 62, 22, "#4F9B8C", 3.5);
          fillStrokeRR(tx + 14, ty + 14, 34, 22, 4, PAL.cream, 2.5);
          fillStrokeRR(tx + 58, ty + 14, 24, 44, 4, PAL.white, 2.5);
          ctx.beginPath();
          ctx.arc(tx + 52, ty + 62, 11, 0, Math.PI * 2);
          ctx.fillStyle = PAL.frameDark;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          // Cartoon Mullet Guy holding a sweeping mop!
          const mx = sx + 128;
          const my = sy + 118 + Math.sin(t * 7) * 3;
          // Plaid shirt body
          fillStrokeRR(mx - 18, my + 24, 36, 44, 8, PAL.red, 3.2);
          // Blue jeans
          fillStrokeRR(mx - 15, my + 64, 13, 30, 4, PAL.blue, 3);
          fillStrokeRR(mx + 2, my + 64, 13, 30, 4, PAL.blue, 3);
          // Mullet hair (back flow!)
          fillStrokeRR(mx - 22, my + 2, 18, 30, 7, PAL.trophyWood, 3);
          // Head
          ctx.beginPath();
          ctx.arc(mx, my + 12, 15, 0, Math.PI * 2);
          ctx.fillStyle = "#F0C5A2";
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          // Big animated mop swaying!
          const mopSwing = Math.sin(t * 5) * 0.22;
          ctx.save();
          ctx.translate(mx + 14, my + 42);
          ctx.rotate(-0.6 + mopSwing);
          ctx.strokeStyle = PAL.trophyWoodShade;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-26, 36);
          ctx.lineTo(44, -46);
          ctx.stroke();
          // Mop head
          fillStrokeRR(30, -68, 32, 28, 10, PAL.white, 3);
          ctx.restore();

          // Happy golden dog bouncing next to him
          const dx = sx + 188;
          const dy = sy + 186 - Math.abs(Math.sin(t * 6)) * 8;
          fillStrokeRR(dx - 16, dy, 32, 22, 8, PAL.gold, 3);
          ctx.beginPath();
          ctx.arc(dx - 10, dy - 6, 11, 0, Math.PI * 2);
          ctx.fillStyle = PAL.gold;
          ctx.fill();
          ctx.stroke();
        } else if (movieId === "rounders") {
          // Underground poker room — green felt table, tall stacks of chips, sliding pocket Aces!
          ctx.fillStyle = "#1E1917";
          ctx.fillRect(sx, sy, sw, sh);

          // Warm overhead pool-lamp cone (flat cel trapezoid)
          ctx.fillStyle = "#2E261F";
          ctx.beginPath();
          ctx.moveTo(sx + sw / 2 - 48, sy);
          ctx.lineTo(sx + sw / 2 + 48, sy);
          ctx.lineTo(sx + sw - 20, sy + sh);
          ctx.lineTo(sx + 20, sy + sh);
          ctx.closePath();
          ctx.fill();

          // Overhead green banker's shade lamp
          fillStrokeRR(sx + sw / 2 - 52, sy - 6, 104, 24, 10, PAL.green, 3.5);
          ctx.fillStyle = PAL.gold;
          ctx.fillRect(sx + sw / 2 - 38, sy + 16, 76, 6);

          // Oval Green Felt Poker Table
          ctx.beginPath();
          ctx.ellipse(sx + sw / 2, sy + sh * 0.78, 224, 108, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.wood;
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          ctx.beginPath();
          ctx.ellipse(sx + sw / 2, sy + sh * 0.78, 198, 86, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.green;
          ctx.fill();
          ctx.stroke();

          // Tall Poker Chip Stacks (left & right)
          const stacks = [
            { x: sx + 74, y: sy + 168, n: 6, col: PAL.red },
            { x: sx + 106, y: sy + 178, n: 8, col: PAL.blue },
            { x: sx + 300, y: sy + 172, n: 7, col: PAL.gold },
            { x: sx + 332, y: sy + 162, n: 5, col: PAL.red }
          ];
          for (const st of stacks) {
            for (let k = 0; k < st.n; k++) {
              fillStrokeRR(st.x, st.y - k * 8, 28, 9, 4, st.col, 2.2);
            }
          }

          // Animated Pocket Aces sliding into center!
          const slide = Math.min(1, (t % 3.2) / 0.8);
          const cardY = sy + 150 - slide * 28;
          ctx.save();
          ctx.translate(sx + sw / 2 - 22, cardY);
          ctx.rotate(-0.14);
          fillStrokeRR(-22, -30, 44, 60, 5, PAL.cream, 3);
          ctx.fillStyle = PAL.ink;
          ctx.font = "900 18px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("A\u2660", 0, 6);
          ctx.restore();

          ctx.save();
          ctx.translate(sx + sw / 2 + 22, cardY + 2);
          ctx.rotate(0.14);
          fillStrokeRR(-22, -30, 44, 60, 5, PAL.cream, 3);
          ctx.fillStyle = PAL.red;
          ctx.font = "900 18px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("A\u2665", 0, 6);
          ctx.restore();
        } else if (movieId === "zoolander") {
          // Fashion Runway with flashing camera bulbs & cartoon "BLUE STEEL" pose!
          ctx.fillStyle = "#1B1E2A";
          ctx.fillRect(sx, sy, sw, sh);

          // Twin sweeping blue spotlights
          ctx.fillStyle = "rgba(46, 107, 176, 0.35)";
          const sway = Math.sin(t * 2.6) * 40;
          ctx.beginPath();
          ctx.moveTo(sx + 60, sy);
          ctx.lineTo(sx + 100, sy);
          ctx.lineTo(sx + sw / 2 + sway + 50, sy + sh);
          ctx.lineTo(sx + sw / 2 + sway - 50, sy + sh);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(sx + sw - 100, sy);
          ctx.lineTo(sx + sw - 60, sy);
          ctx.lineTo(sx + sw / 2 - sway + 50, sy + sh);
          ctx.lineTo(sx + sw / 2 - sway - 50, sy + sh);
          ctx.closePath();
          ctx.fill();

          // Catwalk Runway Floor
          ctx.fillStyle = PAL.wall;
          ctx.beginPath();
          ctx.moveTo(sx + sw / 2 - 64, sy + 146);
          ctx.lineTo(sx + sw / 2 + 64, sy + 146);
          ctx.lineTo(sx + sw - 36, sy + sh);
          ctx.lineTo(sx + 36, sy + sh);
          ctx.closePath();
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          // Cartoon Male Model striking "Blue Steel"
          const cx = sx + sw / 2;
          const cy = sy + 116 + Math.sin(t * 5) * 2;
          // Sleek shiny dark suit
          fillStrokeRR(cx - 24, cy + 28, 48, 64, 10, PAL.frameDark, 3.5);
          // Leopard/patterned collar pop
          fillStrokeRR(cx - 10, cy + 28, 20, 20, 4, PAL.purple, 2.5);
          // Iconic tall spiky hair!
          ctx.fillStyle = PAL.ink;
          ctx.beginPath();
          ctx.moveTo(cx - 18, cy + 4);
          ctx.lineTo(cx - 14, cy - 22);
          ctx.lineTo(cx - 2, cy - 12);
          ctx.lineTo(cx + 8, cy - 26);
          ctx.lineTo(cx + 20, cy - 10);
          ctx.lineTo(cx + 18, cy + 6);
          ctx.closePath();
          ctx.fill();
          // Face with dramatic Blue Steel pout
          ctx.beginPath();
          ctx.arc(cx, cy + 12, 17, 0, Math.PI * 2);
          ctx.fillStyle = "#F0C5A2";
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          // Blue steel eyes + tiny duck-lip pout
          ctx.fillStyle = PAL.blue;
          ctx.fillRect(cx - 9, cy + 7, 5, 4);
          ctx.fillRect(cx + 4, cy + 7, 5, 4);
          ctx.beginPath();
          ctx.arc(cx, cy + 19, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = PAL.red;
          ctx.fill();

          // Flashing paparazzi camera stars!
          for (let f = 0; f < 4; f++) {
            const flashOn = Math.sin(t * 14 + f * 2.1) > 0.72;
            if (!flashOn) continue;
            const fx = f < 2 ? sx + 38 + f * 32 : sx + sw - 70 + (f - 2) * 32;
            const fy = sy + 148 + (f % 2) * 36;
            ctx.beginPath();
            ctx.arc(fx, fy, 12, 0, Math.PI * 2);
            ctx.fillStyle = PAL.cream;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = PAL.ink;
            ctx.stroke();
          }
        } else if (movieId === "austin") {
          // Groovy 60s spinning flat-cel sunburst stripes + red velvet suit silhouette!
          const cx = sx + sw / 2;
          const cy = sy + sh / 2;
          const wedgeCols = [PAL.blue, PAL.gold, PAL.greenBright, PAL.red, PAL.purple, PAL.cream];
          const numWedges = 12;
          for (let i = 0; i < numWedges; i++) {
            const a1 = (i / numWedges) * Math.PI * 2 + t * 0.65;
            const a2 = ((i + 1) / numWedges) * Math.PI * 2 + t * 0.65;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, 290, a1, a2);
            ctx.closePath();
            ctx.fillStyle = wedgeCols[i % wedgeCols.length];
            ctx.fill();
          }

          // Groovy cartoon spy in red crushed velvet suit & thick black glasses!
          const by = sy + 104 + Math.sin(t * 7) * 5;
          // Velvet suit
          fillStrokeRR(cx - 34, by + 34, 68, 84, 14, PAL.red, 3.8);
          // White ruffled cravat
          fillStrokeRR(cx - 10, by + 36, 20, 34, 6, PAL.cream, 2.5);
          // Bob haircut
          ctx.beginPath();
          ctx.arc(cx, by + 12, 24, Math.PI * 0.85, Math.PI * 2.15);
          ctx.fillStyle = PAL.trophyWoodShade;
          ctx.fill();
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          // Face
          ctx.beginPath();
          ctx.arc(cx, by + 16, 17, 0, Math.PI * 2);
          ctx.fillStyle = "#F0C5A2";
          ctx.fill();
          ctx.stroke();
          // Thick black 60s glasses!
          fillStrokeRR(cx - 16, by + 10, 14, 10, 3, PAL.cream, 3);
          fillStrokeRR(cx + 2, by + 10, 14, 10, 3, PAL.cream, 3);
          // Big groovy grin
          ctx.beginPath();
          ctx.arc(cx, by + 24, 6, 0.1 * Math.PI, 0.9 * Math.PI);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
          ctx.stroke();
        } else {
          // GET RICH OR DIE TRYIN' — Crimson sunset skyline, suspension bridge & pulsing gold EQ!
          ctx.fillStyle = PAL.redShade;
          ctx.fillRect(sx, sy, sw, sh * 0.48);
          ctx.fillStyle = PAL.red;
          ctx.fillRect(sx, sy + sh * 0.28, sw, sh * 0.34);

          // Sunset orb
          ctx.beginPath();
          ctx.arc(sx + sw / 2, sy + 126, 46, 0, Math.PI * 2);
          ctx.fillStyle = PAL.gold;
          ctx.fill();

          // Dark city skyline & bridge towers
          ctx.fillStyle = PAL.ink;
          ctx.fillRect(sx, sy + 146, sw, sh - 146);
          const bldgs = [20, 44, 28, 60, 34, 24, 52, 38, 48, 30, 58, 26];
          for (let i = 0; i < bldgs.length; i++) {
            ctx.fillRect(sx + i * 34, sy + 146 - bldgs[i], 30, bldgs[i]);
          }
          // Suspension bridge cables
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx + 92, sy + 56);
          ctx.lineTo(sx + 92, sy + 150);
          ctx.moveTo(sx + 314, sy + 56);
          ctx.lineTo(sx + 314, sy + 150);
          ctx.moveTo(sx, sy + 116);
          ctx.quadraticCurveTo(sx + 92, sy + 56, sx + 203, sy + 132);
          ctx.quadraticCurveTo(sx + 314, sy + 56, sx + sw, sy + 116);
          ctx.stroke();

          // Pulsing gold hip-hop beat equalizer bars along bottom
          for (let b = 0; b < 14; b++) {
            const bh = 16 + Math.abs(Math.sin(t * 7 + b * 0.7)) * 42;
            fillStrokeRR(sx + 24 + b * 26, sy + sh - 54 - bh, 18, bh, 4, b % 2 === 0 ? PAL.gold : PAL.red, 2.5);
          }
        }

        // Bottom Movie Title OSD Ribbon inside CRT
        const m = MOVIES[movieIdx];
        fillStrokeRR(sx + 16, sy + sh - 44, sw - 32, 30, 7, m.badgeCol, 3);
        ctx.fillStyle = m.textCol;
        ctx.font = "900 15px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(m.title, sx + sw / 2, sy + sh - 24);

        // Top-right green VHS/DVD OSD ("PLAY ►" or "PAUSE ❚❚")
        ctx.fillStyle = "#58C26A";
        ctx.font = "900 12px Inter, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(isPlaying ? "PLAY \u25B6" : "PAUSE \u275A\u275A", sx + sw - 16, sy + 24);
        ctx.textAlign = "left";
        ctx.fillText("DVD-VIDEO", sx + 16, sy + 24);
      }

      function drawScreen(time) {
        ctx.save();
        roundRectPath(SCR.x, SCR.y, SCR.w, SCR.h, SCR.r);
        ctx.clip();

        ctx.fillStyle = PAL.crtOff;
        ctx.fillRect(SCR.x, SCR.y, SCR.w, SCR.h);

        if (powerAnim <= 0.02) {
          ctx.fillStyle = "rgba(247, 241, 227, 0.12)";
          ctx.beginPath();
          ctx.moveTo(SCR.x + 28, SCR.y + 18);
          ctx.lineTo(SCR.x + 88, SCR.y + 18);
          ctx.lineTo(SCR.x + 42, SCR.y + 118);
          ctx.lineTo(SCR.x + 14, SCR.y + 118);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          return;
        }

        if (powerAnim < 0.99) {
          const midY = SCR.y + SCR.h / 2;
          const halfH = Math.max(2, (SCR.h / 2) * powerAnim);
          ctx.fillStyle = PAL.cream;
          ctx.fillRect(SCR.x, midY - halfH, SCR.w, halfH * 2);
          ctx.restore();
          return;
        }

        if (transitionTimer > 0) {
          // Classic blue DVD player "READING DISC..." screen!
          ctx.fillStyle = PAL.blue;
          ctx.fillRect(SCR.x, SCR.y, SCR.w, SCR.h);
          fillStrokeRR(SCR.x + 76, SCR.y + 104, SCR.w - 152, 54, 10, PAL.frameDark, 3.5);
          ctx.fillStyle = PAL.cream;
          ctx.font = "900 17px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("LOADING DVD...", SCR.x + SCR.w / 2, SCR.y + 137);
        } else {
          drawMovieScene(MOVIES[movieIdx].id, playElapsed);
        }

        // Optional CRT Scanlines
        if (scanlines) {
          ctx.fillStyle = "rgba(27, 18, 8, 0.15)";
          for (let sy = SCR.y; sy < SCR.y + SCR.h; sy += 4) {
            ctx.fillRect(SCR.x, sy, SCR.w, 1.4);
          }
        }

        // Crisp upper-left glass reflection pill
        ctx.fillStyle = "rgba(247, 241, 227, 0.11)";
        ctx.beginPath();
        ctx.moveTo(SCR.x + 18, SCR.y + 10);
        ctx.lineTo(SCR.x + 64, SCR.y + 10);
        ctx.lineTo(SCR.x + 26, SCR.y + 92);
        ctx.lineTo(SCR.x + 8, SCR.y + 92);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Draw TV, DVD Player, Remote, and Our Transparent DVD Stack!
      function drawScene(time) {
        // 1. Trophy Room Wall Backdrop (not in a locker: the locker is the room)
        if (!TRANSPARENT) {
        ctx.fillStyle = "#24332A";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1D2A22";
        ctx.fillRect(0, 0, W, 434);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 434, W, 4);

        // 2. Walnut Wooden Entertainment Stand
        ctx.fillStyle = PAL.wood;
        ctx.fillRect(0, 456, W, 134);
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(0, 514, W, 76);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 456, W, 5);
        ctx.fillRect(0, 512, W, 4);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(24, 463, 136, 5);

        }

        // In a locker the TV and player stand on the shelf floor, level with the DVD stack.
        ctx.save();
        if (TRANSPARENT) ctx.translate(0, 38);

        // 3. Silver/Slate Early-2000s DVD Player (underneath CRT TV)
        const dvdX = 64;
        const dvdY = 408;
        const dvdW = 502;
        const dvdH = 68;
        fillStrokeRR(dvdX, dvdY, dvdW, dvdH, 10, PAL.wall, 5);
        // Cel lower-right shadow strip
        ctx.fillStyle = PAL.wallShade;
        ctx.fillRect(dvdX + 6, dvdY + dvdH - 16, dvdW - 12, 12);
        ctx.fillRect(dvdX + dvdW - 18, dvdY + 6, 14, dvdH - 12);
        roundRectPath(dvdX, dvdY, dvdW, dvdH, 10);
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Disc Tray Door (left side — slides slightly open during disc swap!)
        const trayShift = trayOpenAnim * 8;
        fillStrokeRR(dvdX + 20, dvdY + 14 + trayShift * 0.4, 166, 24, 5, PAL.frameDark, 3);
        ctx.fillStyle = PAL.cream;
        ctx.font = "900 10px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("DVD-VIDEO", dvdX + 103, dvdY + 30 + trayShift * 0.4);

        // Center Glowing LED Timecode Display
        fillStrokeRR(dvdX + 202, dvdY + 13, 152, 34, 6, "#1E2226", 3);
        if (powerOn) {
          const mins = String(Math.floor(playElapsed / 60)).padStart(2, "0");
          const secs = String(Math.floor(playElapsed % 60)).padStart(2, "0");
          ctx.fillStyle = "#58C26A";
          ctx.font = "900 14px Inter, sans-serif";
          ctx.textAlign = "center";
          const ledTxt = transitionTimer > 0 ? "LOAD..." : (isPlaying ? "\u25B6 00:" + mins + ":" + secs : "\u275A\u275A PAUSE");
          ctx.fillText(ledTxt, dvdX + 278, dvdY + 35);
        }

        // Physical DVD Transport Buttons (right side)
        const btns = ["\u25C0", "\u25B6", "\u25A0", "\u23CF"];
        for (let i = 0; i < btns.length; i++) {
          fillStrokeRR(dvdX + 370 + i * 28, dvdY + 18, 22, 22, 4, PAL.white, 2.5);
          ctx.fillStyle = PAL.ink;
          ctx.font = "900 10px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(btns[i], dvdX + 381 + i * 28, dvdY + 33);
        }

        // 4. Chunky Retro CRT TV sitting on top of the DVD Player
        const tvX = 48;
        const tvY = 34;
        const tvW = 534;
        const tvH = 378;
        fillStrokeRR(tvX, tvY, tvW, tvH, 24, PAL.frame, 5.5);

        ctx.save();
        roundRectPath(tvX + 3, tvY + 3, tvW - 6, tvH - 6, 21);
        ctx.clip();
        ctx.fillStyle = PAL.frameDark;
        ctx.fillRect(tvX + tvW - 26, tvY, 26, tvH);
        ctx.fillRect(tvX, tvY + tvH - 24, tvW, 24);
        ctx.restore();
        roundRectPath(tvX, tvY, tvW, tvH, 24);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Upper-left cream highlight pill on TV
        ctx.fillStyle = PAL.cream;
        roundRectPath(tvX + 24, tvY + 10, 148, 6, 3);
        ctx.fill();

        // Left & Right Built-In Speaker Grilles
        drawSpeakerGrille(tvX + 16, tvY + 86, 32, 204);
        drawSpeakerGrille(tvX + tvW - 48, tvY + 86, 32, 204);

        // Recessed CRT Screen Bezel
        fillStrokeRR(SCR.x - 12, SCR.y - 12, SCR.w + 24, SCR.h + 24, 22, PAL.frameDark, 4);
        fillStrokeRR(SCR.x - 4, SCR.y - 4, SCR.w + 8, SCR.h + 8, 19, PAL.ink, 3);

        // TV Lower Chin Controls & Power LED
        fillStrokeRR(tvX + tvW / 2 - 40, tvY + tvH - 36, 80, 16, 4, PAL.wall, 2.5);
        ctx.fillStyle = PAL.ink;
        ctx.font = "900 9.5px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("DVD-TV", tvX + tvW / 2, tvY + tvH - 24);

        ctx.beginPath();
        ctx.arc(tvX + tvW - 76, tvY + tvH - 28, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = powerOn ? "#58C26A" : PAL.red;
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // 5. Render Animated Movie Screen inside CRT!
        drawScreen(time);

        ctx.restore();

        // 6. The DVD Stack (the five on the player plus three that have no scene, see tools/build_dvd_stack.py) Sitting Right Beside the TV & DVD Player!
        if (dvdStackLoaded) {
          // Ground shadow under DVD stack
          ctx.beginPath();
          ctx.ellipse(768, 474, 140, 18, 0, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(27, 18, 8, 0.34)";
          ctx.fill();
          ctx.drawImage(dvdStackImg, STACK_BOX[0], STACK_BOX[1], STACK_BOX[2], STACK_BOX[3]);
        }

        // 7. Chunky Cel-Shaded DVD Remote Control on the walnut stand in front
        if (!TRANSPARENT) drawRemote(248, 524);
      }

      function drawSpeakerGrille(x, y, w, h) {
        fillStrokeRR(x, y, w, h, 7, PAL.frameDark, 3);
        ctx.fillStyle = PAL.ink;
        for (let sy = y + 12; sy < y + h - 8; sy += 10) {
          ctx.fillRect(x + 6, sy, w - 12, 3);
        }
      }

      function drawRemote(x, y) {
        fillStrokeRR(x, y, 146, 38, 10, PAL.frameDark, 4);
        // Red power button
        ctx.beginPath();
        ctx.arc(x + 20, y + 19, 6, 0, Math.PI * 2);
        ctx.fillStyle = PAL.red;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        // Number / transport pads
        for (let i = 0; i < 4; i++) {
          fillStrokeRR(x + 36 + i * 24, y + 10, 16, 8, 2, PAL.wall, 1.8);
          fillStrokeRR(x + 36 + i * 24, y + 21, 16, 8, 2, i === 3 ? PAL.gold : PAL.white, 1.8);
        }
      }

      function update(dt) {
        const targetPower = powerOn ? 1.0 : 0.0;
        powerAnim += (targetPower - powerAnim) * Math.min(1, dt * 10);
        if (trayOpenAnim > 0) trayOpenAnim = Math.max(0, trayOpenAnim - dt * 2.2);

        if (!powerOn) return;

        if (transitionTimer > 0) {
          transitionTimer = Math.max(0, transitionTimer - dt);
          return;
        }

        if (isPlaying) {
          playElapsed += dt;
          movieTimer += dt;
          if (autoCycle && movieTimer >= 5.5) {
            nextMovie();
          }
        }
      }


      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawScene(performance.now() / 1000);
      }
      function frame(ts) {
        if (!running) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function counts() { return { idx: movieIdx + 1, total: MOVIES.length, title: MOVIES[movieIdx].title }; }
    function togglePlay() { isPlaying = !isPlaying; return { label: isPlaying ? 'Pause' : 'Play', pressed: isPlaying }; }
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      togglePlay();
      if (onChange) onChange(counts());
      var b = document.querySelector('.gntc-tankbar [data-a="play"]');
      if (b) b.textContent = isPlaying ? 'Pause' : 'Play';
    }
    window.addEventListener('keydown', onKeyDown);

    return {
      start: function () { if (running) return; running = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return running; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) {
        if (name === 'next') { if (soundOn) initAudio(); nextMovie(); return {}; }
        if (name === 'play') return togglePlay();
        if (name === 'auto') { autoCycle = !autoCycle; return { label: 'Auto Cycle: ' + (autoCycle ? 'ON' : 'OFF'), pressed: autoCycle }; }
        if (name === 'scanlines') { scanlines = !scanlines; return { label: 'Scanlines: ' + (scanlines ? 'ON' : 'OFF'), pressed: scanlines }; }
        if (name === 'power') { powerOn = !powerOn; if (soundOn) { initAudio(); playSound('power'); } return { label: 'Power: ' + (powerOn ? 'ON' : 'OFF'), pressed: powerOn }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); nextMovie(); if (!running) render(); },   // a click on the TV or the stack swaps the DVD
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Animated singing bass mount (Cody's locker)
  // Drawing code: docs/design-handoff/live/singing-bass-source.html, unchanged except where marked
  // (no wall backdrop in a locker, DOM wiring replaced by the API below).
  // ===========================================================================
  var BASS_CROP = { x: 140, y: 86, w: 690, h: 362 };   // the oval plaque and the bass (no wall)
  var BASS_FULL = { x: 0, y: 0, w: 960, h: 560 };

  function createBassMount(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var running = false, raf = 0, lastTs = 0;
    const W = 960, H = 560;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || BASS_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        trophyWood: "#A86434",
        trophyWoodShade: "#78431F",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        blue: "#2E6BB0",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenDark: "#275738",
        greenLight: "#5B9E6D",
        purple: "#6E468F"
      };

      // 3 Playful Novelty Tunes (frequencies in Hz)
      const TUNES = [
        { name: "River Funk", tempo: 145, notes: [261.6, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7, 392.0] },
        { name: "Beach Shag", tempo: 132, notes: [293.7, 369.9, 440.0, 493.9, 440.0, 369.9, 329.6, 293.7] },
        { name: "Happy Bass", tempo: 160, notes: [329.6, 392.0, 493.9, 523.3, 493.9, 392.0, 440.0, 392.0] }
      ];

      let tuneIdx = 0;
      let autoSing = true;
      let singing = true;
      let singTimer = 0;
      let idleTimer = 0;
      let headTurn = 0; // 0 = flat against plaque, 1 = turned out toward viewer!
      let mouthOpen = 0; // 0..1
      let tailFlap = 0; // -1..1
      let manualFlopTimer = 0;
      let redBtnPress = 0;
      let blinkTimer = 2.4;
      let isBlinking = false;
      let noteIndex = 0;
      let beatAccum = 0;
      let notesParticles = [];
      let soundOn = false;
      let audioCtx = null;
      let lastTime = 0;

      // Red button location on lower-right of wooden plaque
      const RED_BTN = { x: 644, y: 368, r: 20 };

      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playNote(freq) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      }

      function playClick() {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.06);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.06);
      }

      function spawnNoteParticle() {
        const glyphs = ["\u266A", "\u266B"];
        const cols = [PAL.gold, PAL.cream, PAL.blue, PAL.red];
        notesParticles.push({
          x: 325 + (Math.random() - 0.5) * 32,
          y: 256 + (Math.random() - 0.5) * 18,
          vx: -38 - Math.random() * 34,
          vy: -42 - Math.random() * 32,
          glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
          col: cols[Math.floor(Math.random() * cols.length)],
          life: 1.5,
          maxLife: 1.5
        });
      }

      function startSinging() {
        singing = true;
        singTimer = 0;
        redBtnPress = 0.22;
        playClick();
        updateStatus();
      }

      function updateStatus() {
        if (onChange) onChange({ singing: singing, tune: TUNES[tuneIdx].name });
      }

      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      function drawWallBackdrop() {
        if (TRANSPARENT) return;   // in a locker the locker is the wall
        // Trophy Room cabinet wall with flat cel vertical slat lines (zero gradients!)
        ctx.fillStyle = "#24332A";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1E2B23";
        for (let x = 0; x < W; x += 96) {
          ctx.fillRect(x, 0, 48, H);
        }
        // Subtle wainscot molding rail
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(0, 470, W, 90);
        ctx.fillStyle = PAL.wood;
        ctx.fillRect(0, 470, W, 16);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 468, W, 5);
        ctx.fillRect(0, 486, W, 4);
      }

      function drawWoodenPlaque() {
        const cx = W / 2;
        const cy = 266;

        // Flat cel wall shadow under plaque (shifted slightly lower-right, zero blur)
        ctx.beginPath();
        ctx.ellipse(cx + 12, cy + 14, 336, 174, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.32)";
        ctx.fill();

        // Outer beveled walnut oval rim
        ctx.beginPath();
        ctx.ellipse(cx, cy, 336, 174, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.woodShade;
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Inner raised wood face
        ctx.beginPath();
        ctx.ellipse(cx, cy, 308, 150, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();

        // Hard cel lower-right shadow crescent clipped inside inner wood face
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, 308, 150, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.beginPath();
        ctx.ellipse(cx + 28, cy + 24, 310, 152, 0, 0, Math.PI * 2);
        ctx.strokeStyle = PAL.trophyWoodShade;
        ctx.lineWidth = 34;
        ctx.stroke();
        ctx.restore();

        // Re-stroke inner oval border
        ctx.beginPath();
        ctx.ellipse(cx, cy, 308, 150, 0, 0, Math.PI * 2);
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Crisp upper-left cream specular highlight arc on walnut bevel
        ctx.beginPath();
        ctx.ellipse(cx, cy, 322, 162, 0, Math.PI * 1.12, Math.PI * 1.38);
        ctx.strokeStyle = PAL.cream;
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.stroke();

        // Blank Gold Brass Nameplate at Bottom Center of Plaque (Style Bible Style!)
        fillStrokeRR(cx - 88, cy + 96, 176, 36, 7, PAL.gold, 4);
        ctx.fillStyle = PAL.goldShade;
        ctx.fillRect(cx - 82, cy + 120, 164, 8);
        roundRectPath(cx - 88, cy + 96, 176, 36, 7);
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        // Tiny corner rivets + upper-left highlight
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(cx - 76, cy + 102, 46, 4);
        ctx.fillStyle = PAL.ink;
        ctx.beginPath();
        ctx.arc(cx - 76, cy + 114, 3, 0, Math.PI * 2);
        ctx.arc(cx + 76, cy + 114, 3, 0, Math.PI * 2);
        ctx.fill();

        // Iconic Red Push-Button on Lower-Right of Plaque!
        const pressOffset = redBtnPress > 0 ? 3 : 0;
        ctx.beginPath();
        ctx.arc(RED_BTN.x, RED_BTN.y + 4, RED_BTN.r + 3, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(RED_BTN.x, RED_BTN.y + pressOffset, RED_BTN.r, 0, Math.PI * 2);
        ctx.fillStyle = redBtnPress > 0 ? PAL.redShade : PAL.red;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Button highlight pill
        ctx.beginPath();
        ctx.ellipse(RED_BTN.x - 6, RED_BTN.y - 7 + pressOffset, 6, 3, -0.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
      }

      function drawAnimatedBass(time) {
        const cx = W / 2;
        const cy = 250;

        // Flat shadow of bass on plaque (expands slightly when head turns out!)
        ctx.beginPath();
        ctx.ellipse(cx + 6, cy + 28, 198, 62, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.25)";
        ctx.fill();

        // 1. Flapping Tail Fin (Right Side)
        ctx.save();
        ctx.translate(cx + 148, cy + 2);
        const tailAngle = tailFlap * 0.34;
        const tailScaleX = 1 - Math.abs(tailFlap) * 0.22;
        ctx.rotate(tailAngle);
        ctx.scale(tailScaleX, 1);

        ctx.beginPath();
        ctx.moveTo(-10, -18);
        ctx.quadraticCurveTo(56, -68, 92, -62);
        ctx.quadraticCurveTo(72, -10, 68, 0);
        ctx.quadraticCurveTo(74, 16, 94, 58);
        ctx.quadraticCurveTo(50, 66, -10, 18);
        ctx.closePath();
        ctx.fillStyle = PAL.greenDark;
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Tail fin rays
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(14, -10);
        ctx.lineTo(68, -36);
        ctx.moveTo(18, 0);
        ctx.lineTo(58, 0);
        ctx.moveTo(14, 10);
        ctx.lineTo(68, 36);
        ctx.stroke();
        ctx.restore();

        // 2. Spiky Dorsal Fin (Top)
        ctx.beginPath();
        ctx.moveTo(cx - 56, cy - 58);
        ctx.quadraticCurveTo(cx - 28, cy - 118, cx + 10, cy - 96);
        ctx.quadraticCurveTo(cx + 42, cy - 114, cx + 82, cy - 86);
        ctx.quadraticCurveTo(cx + 114, cy - 64, cx + 116, cy - 34);
        ctx.lineTo(cx - 56, cy - 48);
        ctx.closePath();
        ctx.fillStyle = PAL.greenDark;
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // 3. Lower Pelvic & Anal Fins
        ctx.beginPath();
        ctx.moveTo(cx + 56, cy + 42);
        ctx.quadraticCurveTo(cx + 96, cy + 88, cx + 122, cy + 56);
        ctx.lineTo(cx + 118, cy + 28);
        ctx.closePath();
        ctx.fillStyle = PAL.greenDark;
        ctx.fill();
        ctx.stroke();

        // 4. Main Chunky Largemouth Bass Torso
        ctx.beginPath();
        ctx.ellipse(cx + 12, cy, 168, 74, -0.05, 0, Math.PI * 2);
        ctx.fillStyle = PAL.green;
        ctx.fill();

        // Clipped flat cel bands: cream belly, light green back highlight, dark lateral spots!
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx + 12, cy, 168, 74, -0.05, 0, Math.PI * 2);
        ctx.clip();

        // Cream belly band
        ctx.beginPath();
        ctx.ellipse(cx + 12, cy + 68, 178, 56, -0.04, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // Lower shadow band under belly
        ctx.beginPath();
        ctx.ellipse(cx + 18, cy + 86, 178, 42, -0.04, 0, Math.PI * 2);
        ctx.fillStyle = PAL.white;
        ctx.fill();

        // Upper-left light green highlight stripe
        ctx.beginPath();
        ctx.ellipse(cx - 10, cy - 48, 128, 22, -0.06, 0, Math.PI * 2);
        ctx.fillStyle = PAL.greenLight;
        ctx.fill();

        // Classic Largemouth Bass Dark Lateral Blotches
        ctx.fillStyle = PAL.greenDark;
        const spots = [
          [-38, -2, 20, 12],
          [0, -6, 24, 13],
          [42, -4, 22, 12],
          [84, 0, 20, 11],
          [122, 4, 16, 9]
        ];
        for (const [sx, sy, rw, rh] of spots) {
          ctx.beginPath();
          ctx.ellipse(cx + sx, cy + sy, rw, rh, 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Re-stroke body outline
        ctx.beginPath();
        ctx.ellipse(cx + 12, cy, 168, 74, -0.05, 0, Math.PI * 2);
        ctx.lineWidth = 6;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Pectoral Side Fin (flaps slightly with music!)
        ctx.save();
        ctx.translate(cx - 28, cy + 28);
        ctx.rotate(0.2 + Math.sin(time * 12) * (singing ? 0.18 : 0.03));
        ctx.beginPath();
        ctx.ellipse(18, 10, 32, 18, 0.35, 0, Math.PI * 2);
        ctx.fillStyle = PAL.greenLight;
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.restore();

        // 5. Animatronic Turning Head & Singing Big Mouth (Left Side!)
        ctx.save();
        // Pivots outward & scales slightly larger as head turns toward the viewer!
        const hx = cx - 104 - headTurn * 10;
        const hy = cy - 4 + headTurn * 8;
        const hScale = 1 + headTurn * 0.16;
        ctx.translate(hx, hy);
        ctx.scale(hScale, hScale);
        ctx.rotate(-headTurn * 0.12);

        // Gill cover curve
        ctx.beginPath();
        ctx.ellipse(16, 4, 58, 62, 0, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.fillStyle = PAL.green;
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Head dome
        ctx.beginPath();
        ctx.ellipse(-8, -4, 62, 58, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.green;
        ctx.fill();

        // Cream jaw/chin underside
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(-8, -4, 62, 58, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.beginPath();
        ctx.ellipse(-8, 44, 64, 34, 0, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.ellipse(-8, -4, 62, 58, 0, 0, Math.PI * 2);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Crisp upper-left cream specular pill on forehead
        ctx.beginPath();
        ctx.ellipse(-28, -38, 16, 7, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // BIG SINGING MOUTH! (Opens wide & turns front-facing when singing!)
        const mx = -48 + headTurn * 28;
        const my = 18 + headTurn * 4;
        const mw = 26 + headTurn * 12;
        const mh = 7 + mouthOpen * 24;

        ctx.beginPath();
        ctx.ellipse(mx, my, mw, mh, -0.1, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Pinkish-red singing tongue inside mouth when open
        if (mouthOpen > 0.2) {
          ctx.beginPath();
          ctx.ellipse(mx, my + mh * 0.42, mw * 0.56, mh * 0.42, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.red;
          ctx.fill();
        }

        // Chunky upper & lower cartoon bass lips
        ctx.strokeStyle = PAL.greenDark;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(mx, my, mw + 3, mh + 3, -0.1, 0, Math.PI * 2);
        ctx.stroke();

        // Expressive Cartoon Googly Eye (plus second peeking eye when turned toward viewer!)
        const eyeX = -22 + headTurn * 14;
        const eyeY = -18;
        drawBassEye(eyeX, eyeY, 15, isBlinking, singing);
        if (headTurn > 0.35) {
          drawBassEye(eyeX - 30, eyeY + 2, 12 * headTurn, isBlinking, singing);
        }

        ctx.restore();
      }

      function drawBassEye(x, y, r, blinking, happy) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        if (blinking) {
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x - r + 2, y);
          ctx.lineTo(x + r - 2, y);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(x - 1, y, r * 0.48, 0, Math.PI * 2);
          ctx.fillStyle = PAL.ink;
          ctx.fill();
          // Crisp cream eye shine
          ctx.beginPath();
          ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
        }

        // Expressive raised eyebrow while singing
        if (happy) {
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(x, y - r - 3, r * 0.7, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
      }

      function drawMusicNotes() {
        for (const p of notesParticles) {
          const alpha = Math.max(0, p.life / p.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = "900 32px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.lineWidth = 5;
          ctx.strokeStyle = PAL.ink;
          ctx.strokeText(p.glyph, p.x, p.y);
          ctx.fillStyle = p.col;
          ctx.fillText(p.glyph, p.x, p.y);
          ctx.restore();
        }
      }

      function update(dt, time) {
        if (redBtnPress > 0) redBtnPress = Math.max(0, redBtnPress - dt);
        if (manualFlopTimer > 0) manualFlopTimer = Math.max(0, manualFlopTimer - dt);

        // Occasional natural blink
        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          isBlinking = !isBlinking;
          blinkTimer = isBlinking ? 0.14 : (2.2 + Math.random() * 2.4);
        }

        const tune = TUNES[tuneIdx];
        const beatInterval = 60 / tune.tempo;

        if (singing) {
          singTimer += dt;
          headTurn += (1 - headTurn) * Math.min(1, dt * 8);
          tailFlap = Math.sin(time * (tune.tempo / 10)) * 1.0;

          beatAccum += dt;
          if (beatAccum >= beatInterval) {
            beatAccum -= beatInterval;
            const freq = tune.notes[noteIndex % tune.notes.length];
            noteIndex += 1;
            mouthOpen = 1.0;
            playNote(freq);
            spawnNoteParticle();
          } else {
            mouthOpen = Math.max(0.15, mouthOpen - dt * 3.8);
          }

          if (singTimer > 7.5) {
            singing = false;
            idleTimer = 0;
            updateStatus();
          }
        } else {
          headTurn += (0 - headTurn) * Math.min(1, dt * 6);
          mouthOpen += (0 - mouthOpen) * Math.min(1, dt * 8);
          if (manualFlopTimer > 0) {
            tailFlap = Math.sin(time * 24) * 1.1;
          } else {
            tailFlap *= 0.85;
          }
          if (autoSing) {
            idleTimer += dt;
            if (idleTimer > 2.2) {
              startSinging();
            }
          }
        }

        // Update floating music notes
        for (let i = notesParticles.length - 1; i >= 0; i--) {
          const p = notesParticles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) notesParticles.splice(i, 1);
        }
      }

      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        var time = performance.now() / 1000;
        drawWallBackdrop();
        drawWoodenPlaque();
        drawAnimatedBass(time);
        drawMusicNotes();
      }
      function frame(ts) {
        if (!running) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt, ts / 1000);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function counts() { return { singing: singing, tune: TUNES[tuneIdx].name }; }

    return {
      start: function () { if (running) return; running = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return running; },
      enableKeys: function () { /* no keyboard controls */ },
      act: function (name) {
        if (name === 'sing') { if (soundOn) initAudio(); startSinging(); return {}; }
        if (name === 'song') { tuneIdx = (tuneIdx + 1) % TUNES.length; if (soundOn) initAudio(); startSinging(); return { label: 'Tune: ' + TUNES[tuneIdx].name }; }
        if (name === 'flop') { manualFlopTimer = 1.1; if (soundOn) { initAudio(); playClick(); } return {}; }
        if (name === 'auto') { autoSing = !autoSing; return { label: 'Auto Sing: ' + (autoSing ? 'ON' : 'OFF'), pressed: autoSing }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); startSinging(); },   // a click on the bass starts a song
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Wacky inflatable arm-flailing tube man (Shain's locker)
  // Drawing code: docs/design-handoff/live/tube-man-source.html, unchanged except where marked
  // (no backdrop or stand in a locker, DOM wiring replaced by the API below).
  // ===========================================================================
  var TUBE_CROP = { x: 204, y: 44, w: 552, h: 464 };   // the tube man, his flailing arms and the blower (no wall, no stand)
  var TUBE_FULL = { x: 0, y: 0, w: 960, h: 570 };

  function createTubeMan(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var running = false, raf = 0, lastTs = 0;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || TUBE_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        frameDark: "#353B42",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        blue: "#2E6BB0",
        blueShade: "#1E4B7F",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenShade: "#265437",
        purple: "#6E468F",
        purpleShade: "#4B2E64"
      };

      const COLORS = [
        { name: "Red", base: PAL.red, shade: PAL.redShade, btnClass: "btn-red" },
        { name: "Gold", base: PAL.gold, shade: PAL.goldShade, btnClass: "btn-gold" },
        { name: "Purple", base: PAL.purple, shade: PAL.purpleShade, btnClass: "btn-purple" },
        { name: "Blue", base: PAL.blue, shade: PAL.blueShade, btnClass: "btn-blue" },
        { name: "Green", base: PAL.green, shade: PAL.greenShade, btnClass: "btn-green" }
      ];

      const WIND_MODES = [
        { name: "Wacky", speed: 1.0, amp: 1.0 },
        { name: "Turbo", speed: 1.65, amp: 1.38 },
        { name: "Breezy", speed: 0.65, amp: 0.72 }
      ];

      const W = 960;
      const H = 570;
      const BASE_X = W / 2;
      const BASE_Y = 434;

      let colorIdx = 0;
      let windIdx = 0;
      let blowerOn = true;
      let inflation = 1.0; // 1 = fully inflated, 0 = deflated heap
      let gustBoost = 0;
      let soundOn = false;
      let audioCtx = null;
      let lastTime = 0;
      let simTime = 0;

      // Cel-shaded air puff streaks rising from blower & wind gusts
      let puffs = [];

      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playWhoosh(high) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        const bufSize = Math.floor(audioCtx.sampleRate * 0.28);
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const filter = audioCtx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(high ? 420 : 620, now);
        filter.frequency.exponentialRampToValueAtTime(high ? 1150 : 180, now + 0.26);
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        noise.start(now);
      }

      function triggerGust() {
        blowerOn = true;
        gustBoost = 1.0;
        for (let i = 0; i < 9; i++) {
          puffs.push({
            x: BASE_X + (Math.random() - 0.5) * 90,
            y: BASE_Y - 12 - Math.random() * 40,
            vx: (Math.random() - 0.5) * 110,
            vy: -220 - Math.random() * 140,
            len: 22 + Math.random() * 24,
            life: 0.65
          });
        }
        playWhoosh(true);
        updateStatus();
      }

      function updateStatus() {
        if (onChange) onChange({ on: blowerOn, wind: WIND_MODES[windIdx].name });
      }

      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      // Draw a cel-shaded tubular limb (body or arm) along a chain of points with #1B1208 ink outline,
      // base fill, lower-right shadow stripe, and upper-left cream highlight!
      function drawCelTube(pts, radius, baseCol, shadeCol, includeHighlight) {
        if (pts.length < 2) return;

        // 1. Thick outer #1B1208 outline pass
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = radius * 2 + 12;
        ctx.stroke();

        // 2. Main flat base fill pass
        ctx.strokeStyle = baseCol;
        ctx.lineWidth = radius * 2;
        ctx.stroke();

        // 3. Hard cel shadow stripe offset toward lower-right
        ctx.beginPath();
        ctx.moveTo(pts[0].x + radius * 0.34, pts[0].y + radius * 0.14);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x + radius * 0.34, pts[i].y + radius * 0.14);
        }
        ctx.strokeStyle = shadeCol;
        ctx.lineWidth = radius * 0.72;
        ctx.stroke();

        // 4. Crisp #F7F1E3 upper-left highlight stripe (stops cleanly below head)
        if (includeHighlight) {
          const hlEnd = radius > 20 ? pts.length - 1 : pts.length;
          ctx.beginPath();
          ctx.moveTo(pts[0].x - radius * 0.44, pts[0].y - radius * 0.1);
          for (let i = 1; i < hlEnd; i++) {
            ctx.lineTo(pts[i].x - radius * 0.44, pts[i].y - radius * 0.1);
          }
          ctx.strokeStyle = PAL.cream;
          ctx.lineWidth = Math.max(4, radius * 0.22);
          ctx.stroke();
        }
      }

      function computeTubeKinematics(t) {
        const wm = WIND_MODES[windIdx];
        const amp = (wm.amp + gustBoost * 0.65) * inflation;

        // Occasional classic tube-man "waist buckle & snap-back" wave!
        const buckleWave = Math.sin(t * 1.15);
        const buckleDip = buckleWave > 0.78 ? (buckleWave - 0.78) * 3.2 * inflation : 0;

        // Body spine: 10 chained segments from blower base upward
        const segCount = 10;
        const segLen = 29 * (0.28 + 0.72 * inflation);
        const spine = [{ x: BASE_X, y: BASE_Y }];

        let curAngle = -Math.PI / 2;
        for (let i = 1; i <= segCount; i++) {
          const frac = i / segCount;
          const sway =
            Math.sin(t * 4.4 - frac * 2.8) * 0.22 * amp +
            Math.sin(t * 7.8 - frac * 4.6) * 0.11 * amp;

          // Deflate flop to the right when blower is off
          const flopBend = (1 - inflation) * (0.22 + frac * 0.36);
          // Waist buckle dip near middle segments
          const buckleBend = (i >= 3 && i <= 6) ? buckleDip * 0.35 : 0;

          curAngle += sway + flopBend + buckleBend;
          // Keep collapsed body above the shelf floor
          const prev = spine[i - 1];
          let nx = prev.x + Math.cos(curAngle) * segLen;
          let ny = prev.y + Math.sin(curAngle) * segLen;
          if (ny > BASE_Y + 6) ny = BASE_Y + 6;
          spine.push({ x: nx, y: ny, angle: curAngle });
        }

        // Shoulder anchor at segment 6
        const sh = spine[7];
        const shAngle = sh.angle || -Math.PI / 2;
        const perpX = -Math.sin(shAngle);
        const perpY = Math.cos(shAngle);

        // Left & Right crazy flailing arms (7 segments each!)
        const armSegs = 7;
        const armLen = 22 * (0.35 + 0.65 * inflation);

        const leftArm = [{ x: sh.x - perpX * 26, y: sh.y - perpY * 26 }];
        let la = shAngle - 1.15 + Math.sin(t * 6.5) * 0.85 * amp;
        for (let i = 1; i <= armSegs; i++) {
          const f = i / armSegs;
          la +=
            Math.sin(t * 10.5 - f * 4.2) * 0.44 * amp +
            Math.cos(t * 6.2 - f * 2.5) * 0.22 * amp +
            (1 - inflation) * 0.28;
          const p = leftArm[i - 1];
          let ax = p.x + Math.cos(la) * armLen;
          let ay = p.y + Math.sin(la) * armLen;
          if (ay > BASE_Y + 12) ay = BASE_Y + 12;
          leftArm.push({ x: ax, y: ay });
        }

        const rightArm = [{ x: sh.x + perpX * 26, y: sh.y + perpY * 26 }];
        let ra = shAngle + 1.15 + Math.cos(t * 7.1) * 0.85 * amp;
        for (let i = 1; i <= armSegs; i++) {
          const f = i / armSegs;
          ra +=
            Math.cos(t * 11.2 - f * 4.5) * 0.44 * amp +
            Math.sin(t * 5.8 - f * 2.8) * 0.22 * amp +
            (1 - inflation) * 0.26;
          const p = rightArm[i - 1];
          let ax = p.x + Math.cos(ra) * armLen;
          let ay = p.y + Math.sin(ra) * armLen;
          if (ay > BASE_Y + 12) ay = BASE_Y + 12;
          rightArm.push({ x: ax, y: ay });
        }

        return { spine, leftArm, rightArm };
      }

      function drawBackdropAndStand() {
        if (TRANSPARENT) return;   // in a locker the locker is the wall and the floor
        // Trophy Room wall backdrop
        ctx.fillStyle = "#24332A";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1D2A22";
        ctx.fillRect(0, 0, W, 456);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 456, W, 4);

        // Walnut Trophy Room shelf/stand
        ctx.fillStyle = PAL.wood;
        ctx.fillRect(0, 470, W, 100);
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(0, 520, W, 50);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 470, W, 5);
        ctx.fillRect(0, 518, W, 4);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(26, 477, 138, 5);
      }

      function drawBlowerBase(t) {
        const bx = BASE_X - 66;
        const by = BASE_Y - 4;
        const bw = 132;
        const bh = 62;

        // Flat shadow on stand
        ctx.beginPath();
        ctx.ellipse(BASE_X, by + bh + 4, 78, 12, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.34)";
        ctx.fill();

        // Main chunky dark slate blower drum
        fillStrokeRR(bx, by, bw, bh, 14, PAL.frame, 5);
        // Cel right shadow strip
        ctx.fillStyle = PAL.frameDark;
        ctx.fillRect(bx + bw - 22, by + 6, 17, bh - 12);
        roundRectPath(bx, by, bw, bh, 14);
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Upper-left cream highlight pill
        ctx.fillStyle = PAL.cream;
        roundRectPath(bx + 12, by + 8, 44, 5, 3);
        ctx.fill();

        // Circular spinning fan intake grille on front
        const fx = BASE_X - 18;
        const fy = by + 32;
        ctx.beginPath();
        ctx.arc(fx, fy, 18, 0, Math.PI * 2);
        ctx.fillStyle = PAL.frameDark;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Spinning fan blades
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(blowerOn ? t * 18 : 0.4);
        ctx.strokeStyle = PAL.wall;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        for (let b = 0; b < 3; b++) {
          const ang = (b / 3) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * 12, Math.sin(ang) * 12);
          ctx.stroke();
        }
        ctx.restore();

        // Blower Power LED & Gold Plate on right side
        ctx.beginPath();
        ctx.arc(bx + bw - 34, by + 24, 6, 0, Math.PI * 2);
        ctx.fillStyle = blowerOn ? "#58C26A" : PAL.red;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        fillStrokeRR(bx + bw - 54, by + 38, 38, 12, 3, PAL.gold, 2.2);
      }

      function drawTubeManFaceAndHair(head, neck, col, t) {
        const ang = Math.atan2(head.y - neck.y, head.x - neck.x) + Math.PI / 2;

        ctx.save();
        ctx.translate(head.x, head.y);
        ctx.rotate(ang);

        // 5 Wildly Flailing Spiky Cloth Hair Ribbons on Top of Head!
        for (let h = -2; h <= 2; h++) {
          const hx = h * 11;
          const flutter = Math.sin(t * 16 + h * 1.4) * (10 * inflation + gustBoost * 8);
          ctx.beginPath();
          ctx.moveTo(hx - 4, -22);
          ctx.quadraticCurveTo(hx + flutter * 0.6, -44, hx + flutter, -58 - (2 - Math.abs(h)) * 6);
          ctx.lineTo(hx + 6 + flutter * 0.7, -42);
          ctx.lineTo(hx + 4, -22);
          ctx.closePath();
          ctx.fillStyle = col.base;
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.stroke();
        }

        // Goofy Wide-Eyed Cartoon Eyes!
        const eyeY = -4;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 12, eyeY, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();

          // Bouncing pupils
          const px = side * 12 + Math.sin(t * 5) * 2.5;
          const py = eyeY + Math.cos(t * 6) * 1.8;
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fillStyle = PAL.ink;
          ctx.fill();
        }

        // Huge Ecstatic Open Cartoon Grin!
        ctx.beginPath();
        ctx.arc(0, 12, 16, 0.08 * Math.PI, 0.92 * Math.PI);
        ctx.closePath();
        ctx.fillStyle = PAL.ink;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Bright white top teeth strip
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(-11, 13, 22, 5);

        ctx.restore();
      }

      function drawAirPuffs() {
        for (const p of puffs) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life / 0.65);
          ctx.strokeStyle = PAL.cream;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.06, p.y + p.len);
          ctx.stroke();
          ctx.restore();
        }
      }

      function update(dt) {
        const wm = WIND_MODES[windIdx];
        const targetInf = blowerOn ? 1.0 : 0.0;
        inflation += (targetInf - inflation) * Math.min(1, dt * (blowerOn ? 5.5 : 3.2));
        if (gustBoost > 0) gustBoost = Math.max(0, gustBoost - dt * 1.4);

        simTime += dt * (wm.speed + gustBoost * 1.1);

        // Ambient air puff lines when blower is running
        if (blowerOn && Math.random() < dt * (7 + gustBoost * 16)) {
          puffs.push({
            x: BASE_X + (Math.random() - 0.5) * 76,
            y: BASE_Y - 12,
            vx: (Math.random() - 0.5) * 35,
            vy: -170 - Math.random() * 90,
            len: 14 + Math.random() * 14,
            life: 0.55
          });
        }

        for (let i = puffs.length - 1; i >= 0; i--) {
          const p = puffs[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) puffs.splice(i, 1);
        }
      }

      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawBackdropAndStand();
        drawAirPuffs();
        const col = COLORS[colorIdx];
        const kin = computeTubeKinematics(simTime);
        // Flailing arms behind/beside the body, then the chunky torso, then the goofy face and hair
        drawCelTube(kin.leftArm, 15, col.base, col.shade, true);
        drawCelTube(kin.rightArm, 15, col.base, col.shade, true);
        drawCelTube(kin.spine, 31, col.base, col.shade, true);
        const head = kin.spine[kin.spine.length - 1];
        const neck = kin.spine[kin.spine.length - 2];
        drawTubeManFaceAndHair(head, neck, col, simTime);
        // Blower drum in front of the bottom seam
        drawBlowerBase(simTime);
      }
      function frame(ts) {
        if (!running) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function counts() { return { on: blowerOn, wind: WIND_MODES[windIdx].name }; }

    return {
      start: function () { if (running) return; running = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return running; },
      enableKeys: function () { /* no keyboard controls */ },
      act: function (name) {
        if (name === 'gust') { if (soundOn) initAudio(); triggerGust(); return {}; }
        if (name === 'wind') { windIdx = (windIdx + 1) % WIND_MODES.length; updateStatus(); return { label: 'Wind: ' + WIND_MODES[windIdx].name }; }
        if (name === 'color') { colorIdx = (colorIdx + 1) % COLORS.length; return { label: 'Color: ' + COLORS[colorIdx].name }; }
        if (name === 'blower') { blowerOn = !blowerOn; if (soundOn) { initAudio(); playWhoosh(blowerOn); } updateStatus(); return { label: 'Blower: ' + (blowerOn ? 'ON' : 'OFF'), pressed: blowerOn }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); triggerGust(); },   // a click blasts him with a gust
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Animated coding laptop (Trey's locker)
  // Drawing code: docs/design-handoff/live/coding-laptop-source.html, unchanged except where marked
  // (no wall or desk and no coffee mug in a locker, DOM wiring replaced by the API below).
  // ===========================================================================
  var LAPTOP_CROP = { x: 150, y: 38, w: 620, h: 474 };   // the laptop and its shadow (no wall, desk or mug)
  var LAPTOP_FULL = { x: 0, y: 0, w: 960, h: 570 };

  function createCodeLaptop(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var raf = 0, lastTs = 0, keysOn = false, loopOn = false;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || LAPTOP_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        frameDark: "#353B42",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        blue: "#2E6BB0",
        blueLight: "#6BB8E8",
        red: "#C83E37",
        green: "#3B7A52",
        greenBright: "#7AC142",
        purple: "#6E468F",
        purpleLight: "#B388D9",
        screenBg: "#1B2026",
        sidebarBg: "#232931",
        termBg: "#14181D"
      };

      const W = 960;
      const H = 570;

      // Laptop Screen Viewport
      const SCR = {
        x: 222,
        y: 66,
        w: 476,
        h: 286,
        r: 10
      };

      const MODES = [
        {
          name: "App Build",
          file: "trophy_room.ts",
          lines: [
            [{ t: "import ", c: PAL.purpleLight }, { t: "{ renderLocker } ", c: PAL.blueLight }, { t: "from ", c: PAL.purpleLight }, { t: "'./cabinet';", c: PAL.gold }],
            [{ t: "const ", c: PAL.purpleLight }, { t: "LEAGUE ", c: PAL.cream }, { t: "= ", c: PAL.wall }, { t: "'Greenville Natives';", c: PAL.gold }],
            [{ t: "export async function ", c: PAL.purpleLight }, { t: "bootRoom", c: PAL.blueLight }, { t: "(managers) {", c: PAL.cream }],
            [{ t: "  const ", c: PAL.purpleLight }, { t: "shelf ", c: PAL.cream }, { t: "= await ", c: PAL.purpleLight }, { t: "loadTrophies(2009);", c: PAL.blueLight }],
            [{ t: "  for ", c: PAL.purpleLight }, { t: "(const m of managers) {", c: PAL.cream }],
            [{ t: "    renderLocker(m, { ink: ", c: PAL.cream }, { t: "'#1B1208'", c: PAL.gold }, { t: ", cel: true });", c: PAL.cream }],
            [{ t: "  }", c: PAL.cream }],
            [{ t: "  // Mount animated fish tank & CRT TV", c: PAL.greenBright }],
            [{ t: "  return ", c: PAL.purpleLight }, { t: "{ status: ", c: PAL.cream }, { t: "'READY'", c: PAL.greenBright }, { t: ", fps: 60 };", c: PAL.cream }],
            [{ t: "}", c: PAL.cream }]
          ],
          term: [
            "$ npm run build --trophy-room",
            "  vite v5.4 compiling 18 modules...",
            "  ✓ cel-shader.ts        12.4 kB",
            "  ✓ trophy-cabinet.tsx   28.9 kB",
            "  ✓ Build complete in 412ms — LIVE!"
          ]
        },
        {
          name: "AI Agent",
          file: "workflow_agent.py",
          lines: [
            [{ t: "import ", c: PAL.purpleLight }, { t: "asyncio, json", c: PAL.blueLight }],
            [{ t: "from ", c: PAL.purpleLight }, { t: "pipeline ", c: PAL.blueLight }, { t: "import ", c: PAL.purpleLight }, { t: "WorkflowRunner", c: PAL.gold }],
            [{ t: "async def ", c: PAL.purpleLight }, { t: "run_automation", c: PAL.blueLight }, { t: "(tasks):", c: PAL.cream }],
            [{ t: "    runner = WorkflowRunner(mode=", c: PAL.cream }, { t: "'turbo'", c: PAL.gold }, { t: ")", c: PAL.cream }],
            [{ t: "    results = await runner.dispatch(tasks)", c: PAL.cream }],
            [{ t: "    # Verify outputs & push to dashboard", c: PAL.greenBright }],
            [{ t: "    for ", c: PAL.purpleLight }, { t: "job ", c: PAL.cream }, { t: "in ", c: PAL.purpleLight }, { t: "results:", c: PAL.cream }],
            [{ t: "        print(", c: PAL.blueLight }, { t: "f'DONE: {job.name} ({job.ms}ms)'", c: PAL.gold }, { t: ")", c: PAL.blueLight }],
            [{ t: "    return ", c: PAL.purpleLight }, { t: "len(results)", c: PAL.blueLight }]
          ],
          term: [
            "$ python3 workflow_agent.py --watch",
            "  [OK] Connected to Eastern NC workspace",
            "  [OK] Synced 42 stats rows -> verified",
            "  [OK] Exported 10 PNG assets (0 errors)",
            "  ✓ All agent jobs healthy (99.9%)"
          ]
        },
        {
          name: "Deploy",
          file: "deploy_prod.sh",
          lines: [
            [{ t: "#!/usr/bin/env bash", c: PAL.greenBright }],
            [{ t: "set ", c: PAL.purpleLight }, { t: "-euo pipefail", c: PAL.gold }],
            [{ t: "echo ", c: PAL.blueLight }, { t: "'==> Bundling Trophy Room assets...'", c: PAL.gold }],
            [{ t: "docker ", c: PAL.blueLight }, { t: "build -t natives-hub:latest .", c: PAL.cream }],
            [{ t: "kubectl ", c: PAL.blueLight }, { t: "rollout status deploy/hub", c: PAL.cream }],
            [{ t: "# Health check edge CDN endpoints", c: PAL.greenBright }],
            [{ t: "curl ", c: PAL.blueLight }, { t: "-fsS https://hub.local/health", c: PAL.gold }],
            [{ t: "echo ", c: PAL.blueLight }, { t: "'DEPLOY SUCCESSFUL [200 OK]'", c: PAL.greenBright }]
          ],
          term: [
            "$ ./deploy_prod.sh --env=production",
            "  => Pushing container layer 4/4...",
            "  => Edge cache warmed (Greenville, NC)",
            "  => Health check: 200 OK (18ms)",
            "  ✓ Production release v2.4 is LIVE!"
          ]
        }
      ];

      const SPEEDS = [
        { name: "Normal", cps: 26 },
        { name: "Turbo", cps: 62 },
        { name: "Chill", cps: 14 }
      ];

      let modeIdx = 0;
      let speedIdx = 0;
      let running = true;
      let charCursor = 0;
      let lineIndex = 0;
      let totalLinesTyped = 128;
      let typedAccum = 0;
      let termStep = 0;
      let buildProgress = 0;
      let buildFlash = 0;
      let activeKeyCol = -1;
      let activeKeyRow = -1;
      let keyFlashTimer = 0;
      let soundOn = false;
      let audioCtx = null;
      let lastTime = 0;

      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playKeyClick() {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520 + Math.random() * 240, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.025);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.03);
      }

      function playBuildChime() {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        [523.25, 659.25, 783.99].forEach((f, i) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f, now + i * 0.07);
          gain.gain.setValueAtTime(0.09, now + i * 0.07);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + i * 0.07);
          osc.stop(now + i * 0.07 + 0.19);
        });
      }

      function triggerBuild() {
        buildProgress = 0.02;
        termStep = 0;
        buildFlash = 0;
        playBuildChime();
      }

      function updateReadout() {
        if (onChange) onChange({ running: running, lines: totalLinesTyped });
      }

      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      function lineLength(tokens) {
        let len = 0;
        for (const tk of tokens) len += tk.t.length;
        return len;
      }

      function drawCodeScreen(time) {
        ctx.save();
        roundRectPath(SCR.x, SCR.y, SCR.w, SCR.h, SCR.r);
        ctx.clip();

        // Main dark IDE background
        ctx.fillStyle = PAL.screenBg;
        ctx.fillRect(SCR.x, SCR.y, SCR.w, SCR.h);

        // Top Window Titlebar
        const tbH = 26;
        ctx.fillStyle = "#293038";
        ctx.fillRect(SCR.x, SCR.y, SCR.w, tbH);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(SCR.x, SCR.y + tbH, SCR.w, 2.5);

        // Traffic light window buttons
        const dots = [PAL.red, PAL.gold, PAL.greenBright];
        dots.forEach((col, i) => {
          ctx.beginPath();
          ctx.arc(SCR.x + 16 + i * 16, SCR.y + 13, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        });

        // Active filename tab
        const mode = MODES[modeIdx];
        fillStrokeRR(SCR.x + 76, SCR.y + 4, 134, 20, 4, PAL.screenBg, 1.8);
        ctx.fillStyle = PAL.cream;
        ctx.font = "700 10.5px monospace";
        ctx.textAlign = "left";
        ctx.fillText(mode.file, SCR.x + 86, SCR.y + 17.5);

        // Left Explorer Sidebar
        const sbW = 86;
        ctx.fillStyle = PAL.sidebarBg;
        ctx.fillRect(SCR.x, SCR.y + tbH + 2, sbW, SCR.h - tbH - 2);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(SCR.x + sbW, SCR.y + tbH + 2, 2.5, SCR.h - tbH - 2);

        const sidebarFiles = ["trophy_room.ts", "workflow.py", "deploy.sh", "styles.css", "assets/"];
        ctx.font = "700 9px monospace";
        sidebarFiles.forEach((f, i) => {
          const active = i === modeIdx;
          if (active) {
            ctx.fillStyle = PAL.blue;
            ctx.fillRect(SCR.x + 4, SCR.y + tbH + 10 + i * 19, sbW - 8, 15);
          }
          ctx.fillStyle = active ? PAL.cream : PAL.wall;
          ctx.fillText(f, SCR.x + 8, SCR.y + tbH + 21 + i * 19);
        });

        // Main Code Editor Pane
        const edX = SCR.x + sbW + 10;
        const edY = SCR.y + tbH + 18;
        const termH = 84;
        const lineH = 16.5;

        ctx.font = "700 11px monospace";
        ctx.textAlign = "left";

        const lines = mode.lines;
        for (let i = 0; i <= lineIndex && i < lines.length; i++) {
          const y = edY + i * lineH;
          if (y > SCR.y + SCR.h - termH - 8) break;

          // Line number gutter
          ctx.fillStyle = PAL.wallShade;
          ctx.fillText(String(i + 1).padStart(2, " "), edX, y);

          let x = edX + 22;
          let remain = i < lineIndex ? 999 : Math.floor(charCursor);

          for (const tk of lines[i]) {
            if (remain <= 0) break;
            const piece = tk.t.slice(0, remain);
            ctx.fillStyle = tk.c;
            ctx.fillText(piece, x, y);
            x += ctx.measureText(piece).width;
            remain -= piece.length;
          }

          // Blinking gold block cursor on active line
          if (i === lineIndex && Math.sin(time * 9) > -0.25) {
            ctx.fillStyle = PAL.gold;
            ctx.fillRect(x + 1, y - 10, 7, 12);
          }
        }

        // Bottom Integrated Terminal Pane
        const ty = SCR.y + SCR.h - termH;
        ctx.fillStyle = PAL.termBg;
        ctx.fillRect(SCR.x + sbW + 2, ty, SCR.w - sbW - 2, termH);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(SCR.x + sbW + 2, ty, SCR.w - sbW - 2, 2.5);

        ctx.fillStyle = PAL.wall;
        ctx.font = "800 9px Inter, sans-serif";
        ctx.fillText("TERMINAL", edX, ty + 13);

        // Live Build Progress Bar inside Terminal Header
        const pbX = SCR.x + SCR.w - 118;
        fillStrokeRR(pbX, ty + 5, 104, 10, 4, PAL.frameDark, 1.5);
        const pct = Math.min(1, buildProgress);
        ctx.fillStyle = pct >= 1 ? PAL.greenBright : PAL.gold;
        ctx.fillRect(pbX + 2, ty + 7, Math.max(4, pct * 100), 6);

        // Terminal Log Lines
        ctx.font = "700 10px monospace";
        const visibleTerm = Math.min(mode.term.length, Math.floor(termStep) + 1);
        for (let k = 0; k < visibleTerm; k++) {
          const line = mode.term[k];
          ctx.fillStyle = line.includes("✓") || line.includes("LIVE")
            ? PAL.greenBright
            : (line.startsWith("$") ? PAL.gold : PAL.cream);
          ctx.fillText(line, edX, ty + 28 + k * 13);
        }

        // Brief green flash badge when build completes!
        if (buildFlash > 0) {
          fillStrokeRR(SCR.x + SCR.w - 116, SCR.y + 34, 102, 24, 6, PAL.green, 2.5);
          ctx.fillStyle = PAL.cream;
          ctx.font = "900 10.5px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("BUILD OK!", SCR.x + SCR.w - 65, SCR.y + 50);
        }

        // Crisp upper-left glass glare stripe
        ctx.fillStyle = "rgba(247, 241, 227, 0.08)";
        ctx.beginPath();
        ctx.moveTo(SCR.x + 20, SCR.y + 6);
        ctx.lineTo(SCR.x + 74, SCR.y + 6);
        ctx.lineTo(SCR.x + 32, SCR.y + 104);
        ctx.lineTo(SCR.x + 10, SCR.y + 104);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      function drawLaptopAndDesk(time) {
        // 1. Trophy Room Wall Backdrop and 2. walnut desk (not in a locker: the locker is the room)
        if (!TRANSPARENT) {
        ctx.fillStyle = "#24332A";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1D2A22";
        ctx.fillRect(0, 0, W, 410);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 410, W, 4);

        // 2. Walnut Wooden Desk
        ctx.fillStyle = PAL.wood;
        ctx.fillRect(0, 430, W, 140);
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(0, 496, W, 74);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 430, W, 5);
        ctx.fillRect(0, 494, W, 4);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(24, 437, 136, 5);

        }

        // 3. Steaming purple coffee mug (Right of Laptop), full view only
        if (!TRANSPARENT) drawCelsiusCan(798, 344, time);

        // 4. Laptop Screen Lid (Brushed Aluminum / Slate #8A929A with #1B1208 Outline)
        const lidX = 202;
        const lidY = 44;
        const lidW = 516;
        const lidH = 330;
        fillStrokeRR(lidX, lidY, lidW, lidH, 20, PAL.frame, 5.5);

        // Lower-right cel bevel shade on lid
        ctx.save();
        roundRectPath(lidX + 3, lidY + 3, lidW - 6, lidH - 6, 17);
        ctx.clip();
        ctx.fillStyle = PAL.frameDark;
        ctx.fillRect(lidX + lidW - 18, lidY, 18, lidH);
        ctx.restore();
        roundRectPath(lidX, lidY, lidW, lidH, 20);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Upper-left cream specular highlight on lid rim
        ctx.fillStyle = PAL.cream;
        roundRectPath(lidX + 22, lidY + 8, 132, 5, 3);
        ctx.fill();

        // Tiny webcam dot centered at top bezel
        ctx.beginPath();
        ctx.arc(lidX + lidW / 2, lidY + 13, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();

        // Recessed screen bezel rim
        fillStrokeRR(SCR.x - 4, SCR.y - 4, SCR.w + 8, SCR.h + 8, 12, PAL.ink, 3);

        // Render Live Running Code inside Screen!
        drawCodeScreen(time);

        // Hinge Bar
        fillStrokeRR(266, 368, 388, 14, 5, PAL.frameDark, 4);

        // 5. Angled Trapezoid Aluminum Keyboard Deck
        const deckTopY = 376;
        const deckBotY = 478;
        // Flat desk shadow under laptop base
        ctx.beginPath();
        ctx.ellipse(460, deckBotY + 14, 308, 16, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.34)";
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(202, deckTopY);
        ctx.lineTo(718, deckTopY);
        ctx.lineTo(762, deckBotY);
        ctx.lineTo(158, deckBotY);
        ctx.closePath();
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Front lip thickness of laptop base
        fillStrokeRR(158, deckBotY - 2, 604, 18, 6, PAL.wallShade, 5);
        // Thumb notch + green power LED on front lip
        fillStrokeRR(424, deckBotY, 72, 8, 3, PAL.frameDark, 2.2);
        ctx.beginPath();
        ctx.arc(734, deckBotY + 7, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = running ? PAL.greenBright : PAL.gold;
        ctx.fill();

        // Keyboard Well & Live Typing Keys!
        const rows = 4;
        for (let r = 0; r < rows; r++) {
          const ry = deckTopY + 12 + r * 14;
          const cols = r === 3 ? 9 : 14;
          const inset = 228 - r * 8;
          const rowW = (920 - inset * 2);
          const step = rowW / cols;
          for (let c = 0; c < cols; c++) {
            const isSpace = r === 3 && c >= 3 && c <= 5;
            if (r === 3 && c > 3 && c <= 5) continue;
            const kw = isSpace ? step * 3 - 5 : step - 5;
            const lit = keyFlashTimer > 0 && r === activeKeyRow && c === activeKeyCol;
            fillStrokeRR(inset + c * step, ry, kw, 10, 2.5, lit ? PAL.gold : PAL.frameDark, 2);
          }
        }

        // Glass Trackpad (lower center of deck)
        fillStrokeRR(394, deckTopY + 70, 132, 26, 6, PAL.wallShade, 2.8);
      }

      function drawCelsiusCan(x, y, time) {
        const cw = 52;
        const ch = 114;

        // Flat desk shadow under can
        ctx.beginPath();
        ctx.ellipse(x + cw / 2, y + ch + 4, 32, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.32)";
        ctx.fill();

        // Tapered silver aluminum top shoulder & rim
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 10);
        ctx.lineTo(x + cw - 6, y + 10);
        ctx.lineTo(x + cw, y + 20);
        ctx.lineTo(x, y + 20);
        ctx.closePath();
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Silver rim cap + tiny popped pull-tab on top
        fillStrokeRR(x + 5, y + 4, cw - 10, 8, 4, PAL.white, 3.2);
        fillStrokeRR(x + 19, y - 4, 14, 9, 3, PAL.wall, 2.8);

        // Main slim tall white energy drink can body
        fillStrokeRR(x, y + 18, cw, ch - 18, 8, PAL.white, 4.5);

        // Clipped Celsius-style bold color bands (no writing!) + flat cel shadow
        ctx.save();
        roundRectPath(x + 2, y + 20, cw - 4, ch - 22, 6);
        ctx.clip();

        // Sweeping vibrant coral-red & gold lower flavor wave
        ctx.beginPath();
        ctx.moveTo(x, y + 72);
        ctx.quadraticCurveTo(x + cw * 0.5, y + 58, x + cw, y + 74);
        ctx.lineTo(x + cw, y + ch);
        ctx.lineTo(x, y + ch);
        ctx.closePath();
        ctx.fillStyle = PAL.red;
        ctx.fill();

        // Gold citrus accent stripe above the wave
        ctx.beginPath();
        ctx.moveTo(x, y + 66);
        ctx.quadraticCurveTo(x + cw * 0.5, y + 52, x + cw, y + 68);
        ctx.lineTo(x + cw, y + 76);
        ctx.quadraticCurveTo(x + cw * 0.5, y + 60, x, y + 74);
        ctx.closePath();
        ctx.fillStyle = PAL.gold;
        ctx.fill();

        // Stylized blank citrus slice emblem in lower center (no text)
        ctx.beginPath();
        ctx.arc(x + cw * 0.5, y + 92, 11, 0, Math.PI * 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + cw * 0.5, y + 92, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // Hard cel lower-right shadow strip along right edge of can
        ctx.fillStyle = "rgba(27, 18, 8, 0.18)";
        ctx.fillRect(x + cw - 13, y + 18, 13, ch - 18);

        ctx.restore();

        // Re-stroke bold #1B1208 can outline
        roundRectPath(x, y + 18, cw, ch - 18, 8);
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Crisp upper-left cream specular highlight strip
        ctx.fillStyle = PAL.cream;
        roundRectPath(x + 7, y + 26, 6, 48, 3);
        ctx.fill();

        // Tiny crisp cold condensation sparkles around can
        const shimmer = Math.sin(time * 4) > 0 ? 1 : 0;
        ctx.fillStyle = PAL.blueLight;
        const drops = [[36, 36, 2.4], [18, 50, 2.1], [34, 54 + shimmer, 1.9]];
        for (const [dx, dy, dr] of drops) {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, dr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      function update(dt) {
        if (keyFlashTimer > 0) keyFlashTimer = Math.max(0, keyFlashTimer - dt);
        if (buildFlash > 0) buildFlash = Math.max(0, buildFlash - dt);

        // Chilled energy drink can sits crisp and cold beside the laptop

        if (!running) return;

        const mode = MODES[modeIdx];
        const spd = SPEEDS[speedIdx];

        // Advance live typing
        typedAccum += dt * spd.cps;
        while (typedAccum >= 1) {
          typedAccum -= 1;
          charCursor += 1;
          activeKeyRow = Math.floor(Math.random() * 4);
          activeKeyCol = Math.floor(Math.random() * 9);
          keyFlashTimer = 0.08;
          if (Math.random() < 0.45) playKeyClick();

          const curLen = lineLength(mode.lines[lineIndex]);
          if (charCursor > curLen + 4) {
            charCursor = 0;
            lineIndex += 1;
            totalLinesTyped += 1;
            updateReadout();
            if (lineIndex >= mode.lines.length) {
              lineIndex = 0;
              buildProgress = 0.05;
              termStep = 0;
            }
          }
        }

        // Advance terminal build progress
        if (buildProgress < 1) {
          buildProgress = Math.min(1, buildProgress + dt * 0.28);
          termStep = Math.min(mode.term.length - 1, buildProgress * mode.term.length);
          if (buildProgress >= 1) {
            buildFlash = 1.6;
            playBuildChime();
          }
        }
      }

      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawLaptopAndDesk(performance.now() / 1000);
      }
      function frame(ts) {
        if (!loopOn) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function counts() { return { running: running, lines: totalLinesTyped }; }
    function togglePause() { running = !running; updateReadout(); return { label: running ? 'Pause' : 'Resume', pressed: running }; }
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      var r = togglePause();
      var b = document.querySelector('.gntc-tankbar [data-a="pause"]');
      if (b) b.textContent = r.label;
    }
    window.addEventListener('keydown', onKeyDown);

    return {
      start: function () { if (loopOn) return; loopOn = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { loopOn = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return loopOn; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) {
        if (name === 'build') { if (soundOn) initAudio(); triggerBuild(); return {}; }
        if (name === 'mode') {
          modeIdx = (modeIdx + 1) % MODES.length; lineIndex = 0; charCursor = 0; buildProgress = 0.05; termStep = 0;
          return { label: 'Code: ' + MODES[modeIdx].name };
        }
        if (name === 'speed') { speedIdx = (speedIdx + 1) % SPEEDS.length; return { label: 'Speed: ' + SPEEDS[speedIdx].name }; }
        if (name === 'pause') return togglePause();
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); triggerBuild(); },   // a click on the laptop triggers a build
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Wind-up T-Rex toy (Taylor's locker)
  // Drawing code: docs/design-handoff/live/wind-up-trex-source.html, unchanged except where marked
  // (no wall or shelf, a short patrol and no roar rings in a locker; DOM wiring replaced by the API below).
  // ===========================================================================
  var REX_CROP = { x: 203, y: 212, w: 620, h: 268 };   // the toy's patrol along the bay floor and its shadow
  var REX_FULL = { x: 0, y: 0, w: 960, h: 560 };

  function createWindUpRex(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var raf = 0, lastTs = 0, keysOn = false, loopOn = false;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || REX_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        wall: "#8A929A",
        wood: "#7A5E48",
        woodShade: "#574131",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        blue: "#2E6BB0",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenShade: "#265437",
        greenLight: "#5B9E6D",
        purple: "#6E468F",
        purpleShade: "#4B2E64"
      };

      const COLORS = [
        { name: "Green", base: PAL.green, shade: PAL.greenShade, hi: PAL.greenLight, belly: PAL.cream, btnClass: "btn-green" },
        { name: "Red", base: PAL.red, shade: PAL.redShade, hi: "#DF625B", belly: PAL.gold, btnClass: "btn-red" },
        { name: "Purple", base: PAL.purple, shade: PAL.purpleShade, hi: "#8F65B3", belly: PAL.gold, btnClass: "btn-purple" },
        { name: "Gold", base: PAL.gold, shade: PAL.goldShade, hi: "#F4CB68", belly: PAL.cream, btnClass: "btn-gold" }
      ];

      const W = 960;
      const H = 560;
      const FLOOR_Y = 458;

      let colorIdx = 0;
      let autoStomp = true;
      let soundOn = false;
      let audioCtx = null;
      let animId = null;
      let lastTime = 0;

      // Toy T-Rex State
      const dino = {
        x: 470,
        dir: 1, // 1 = facing right, -1 = facing left
        walkPhase: 0,
        roarTimer: 0,
        nextAutoRoar: 3.6,
        turboTimer: 0,
        keyAngle: 0,
        jawOpen: 0,
        shelfShake: 0,
        lastStepSign: 1
      };

      let dustPuffs = [];
      let roarRings = [];

      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playSound(kind) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        if (kind === "roar") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(190, now);
          osc.frequency.linearRampToValueAtTime(115, now + 0.18);
          osc.frequency.exponentialRampToValueAtTime(62, now + 0.45);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.48);
        } else if (kind === "stomp") {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(110, now);
          osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.09);
        } else if (kind === "wind") {
          // 4 rapid toy wind-up ratchet clicks
          for (let i = 0; i < 4; i++) {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = "square";
            osc.frequency.setValueAtTime(460 + i * 60, now + i * 0.055);
            gain.gain.setValueAtTime(0.08, now + i * 0.055);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.035);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now + i * 0.055);
            osc.stop(now + i * 0.055 + 0.04);
          }
        }
      }

      function triggerRoar() {
        dino.roarTimer = 1.15;
        dino.shelfShake = 0.25;
        playSound("roar");
        roarRings.push({
          x: dino.x + dino.dir * 126,
          y: FLOOR_Y - 196,
          r: 18,
          life: 0.75,
          dir: dino.dir
        });
        updateStatus();
      }

      function triggerWindUp() {
        dino.turboTimer = 3.2;
        playSound("wind");
        updateStatus();
      }

      function spawnDust(fx) {
        for (let i = 0; i < 4; i++) {
          dustPuffs.push({
            x: fx + (Math.random() - 0.5) * 26,
            y: FLOOR_Y - 4,
            vx: (Math.random() - 0.5) * 44,
            vy: -22 - Math.random() * 24,
            r: 6 + Math.random() * 6,
            life: 0.45
          });
        }
      }

      function updateStatus() {
        // (was DOM text and a status dot; now reported through onChange)
        if (onChange) onChange(counts());
      }

      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      function drawBackdropAndShelf() {
        if (TRANSPARENT) return;   // the locker picture supplies the wall and the shelf
        const shakeY = dino.shelfShake > 0 ? Math.sin(dino.shelfShake * 70) * 3 : 0;

        // Trophy Room Wall Backdrop
        ctx.fillStyle = "#24332A";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1D2A22";
        ctx.fillRect(0, 0, W, 444);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 444, W, 4);

        // Walnut Trophy Room Shelf
        ctx.save();
        ctx.translate(0, shakeY);
        ctx.fillStyle = PAL.wood;
        ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y + 8);
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(0, FLOOR_Y + 46, W, H - FLOOR_Y);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, FLOOR_Y, W, 5);
        ctx.fillRect(0, FLOOR_Y + 44, W, 4);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(26, FLOOR_Y + 7, 140, 5);
        ctx.restore();
      }

      function drawTRexToy(time) {
        const col = COLORS[colorIdx];
        const isWalking = autoStomp && dino.roarTimer <= 0;
        const stepSin = isWalking ? Math.sin(dino.walkPhase) : 0;
        const stepCos = isWalking ? Math.cos(dino.walkPhase) : 0;
        const bodyBob = isWalking ? Math.abs(stepSin) * -10 : Math.sin(time * 2.5) * -2;
        const roarLean = dino.roarTimer > 0 ? 0.14 : 0;

        // Ground shadow on walnut shelf
        ctx.beginPath();
        ctx.ellipse(dino.x - dino.dir * 8, FLOOR_Y + 6, 114, 14, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.34)";
        ctx.fill();

        ctx.save();
        ctx.translate(dino.x, FLOOR_Y - 120 + bodyBob);
        ctx.scale(dino.dir, 1);
        ctx.rotate(roarLean);

        // 1. Back Leg (Articulated Plastic Toy Leg)
        drawDinoLeg(-24, 34, -stepSin * 0.36, col.shade, col.shade, true);

        // 2. Chunky Swaying Tail (Left Side)
        const tailWag = Math.sin(time * (dino.turboTimer > 0 ? 12 : 6)) * 10;
        ctx.beginPath();
        ctx.moveTo(-42, -2);
        ctx.quadraticCurveTo(-132, -26 + tailWag, -188, -54 + tailWag * 1.4);
        ctx.quadraticCurveTo(-148, 22 + tailWag * 0.6, -34, 48);
        ctx.closePath();
        ctx.fillStyle = col.base;
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Tail dorsal ridge spikes
        ctx.fillStyle = col.shade;
        const tailSpikes = [[-136, -34 + tailWag], [-104, -22 + tailWag * 0.6], [-72, -14 + tailWag * 0.3]];
        for (const [sx, sy] of tailSpikes) {
          ctx.beginPath();
          ctx.moveTo(sx - 10, sy + 6);
          ctx.lineTo(sx - 2, sy - 14);
          ctx.lineTo(sx + 10, sy + 4);
          ctx.closePath();
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }

        // 3. Chunky Toy Torso
        ctx.beginPath();
        ctx.ellipse(-8, 6, 68, 56, -0.35, 0, Math.PI * 2);
        ctx.fillStyle = col.base;
        ctx.fill();

        // Clipped Cream Belly & Cel Lower Shadow
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(-8, 6, 68, 56, -0.35, 0, Math.PI * 2);
        ctx.clip();

        // Cream/gold belly plate
        ctx.beginPath();
        ctx.ellipse(26, 26, 46, 46, -0.25, 0, Math.PI * 2);
        ctx.fillStyle = col.belly;
        ctx.fill();

        // Hard cel lower-right shadow crescent
        ctx.beginPath();
        ctx.ellipse(-4, 46, 74, 34, -0.2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.16)";
        ctx.fill();
        ctx.restore();

        // Re-stroke torso outline
        ctx.beginPath();
        ctx.ellipse(-8, 6, 68, 56, -0.35, 0, Math.PI * 2);
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Crisp upper-left highlight on back
        ctx.beginPath();
        ctx.ellipse(-34, -28, 18, 7, -0.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // 4. Spinning Gold Brass Wind-Up Key on Side of Toy!
        ctx.save();
        ctx.translate(-34, 8);
        const keyScaleY = Math.cos(dino.keyAngle);
        // Key hub rivet
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Spinning key bow wings
        ctx.scale(1, Math.max(0.22, Math.abs(keyScaleY)));
        fillStrokeRR(-22, -20, 44, 40, 12, PAL.gold, 3.8);
        fillStrokeRR(-12, -10, 24, 20, 6, col.base, 3);
        ctx.restore();

        // 5. Front Articulated Leg with Plastic Toy Rivet Joint
        drawDinoLeg(6, 36, stepSin * 0.36, col.base, col.shade, false);

        // 6. Tiny Flailing T-Rex Toy Arm!
        ctx.save();
        ctx.translate(46, -12);
        const armFlap = dino.roarTimer > 0
          ? Math.sin(time * 28) * 0.45
          : Math.sin(time * 6) * 0.12;
        ctx.rotate(0.25 + armFlap);
        fillStrokeRR(-4, -8, 34, 15, 7, col.base, 4);
        // Tiny 2-claw hand
        ctx.beginPath();
        ctx.moveTo(28, -4);
        ctx.lineTo(36, 2);
        ctx.lineTo(28, 6);
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 3.5;
        ctx.stroke();
        // Toy shoulder rivet
        ctx.beginPath();
        ctx.arc(2, 0, 5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        ctx.restore();

        // 7. Big Chunky T-Rex Head with Hinged Chomping Jaw!
        ctx.save();
        ctx.translate(36, -68);
        ctx.rotate(-0.08 - dino.jawOpen * 0.16);

        // Lower Hinged Jaw (rotates open on ROAR!)
        ctx.save();
        ctx.translate(8, 12);
        ctx.rotate(dino.jawOpen * 0.62);
        fillStrokeRR(-8, -4, 72, 24, 10, col.base, 5);
        // Lower teeth
        ctx.fillStyle = PAL.cream;
        for (let t = 0; t < 3; t++) {
          ctx.beginPath();
          ctx.moveTo(14 + t * 15, -4);
          ctx.lineTo(20 + t * 15, -13);
          ctx.lineTo(26 + t * 15, -4);
          ctx.closePath();
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }
        // Red tongue when roaring
        if (dino.jawOpen > 0.25) {
          ctx.beginPath();
          ctx.ellipse(26, 2, 18, 8, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.red;
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Upper Snout & Cranium
        ctx.beginPath();
        ctx.moveTo(-24, 12);
        ctx.quadraticCurveTo(-30, -48, 22, -46);
        ctx.lineTo(78, -32);
        ctx.quadraticCurveTo(96, -26, 94, -4);
        ctx.quadraticCurveTo(92, 12, 72, 12);
        ctx.lineTo(-24, 12);
        ctx.closePath();
        ctx.fillStyle = col.base;
        ctx.fill();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Upper-left cream highlight on snout bridge
        ctx.fillStyle = PAL.cream;
        roundRectPath(12, -38, 34, 7, 3.5);
        ctx.fill();

        // Nostril
        ctx.beginPath();
        ctx.arc(76, -18, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();

        // Upper Sharp Cartoon Teeth
        ctx.fillStyle = PAL.cream;
        for (let t = 0; t < 4; t++) {
          ctx.beginPath();
          ctx.moveTo(22 + t * 16, 12);
          ctx.lineTo(28 + t * 16, 22);
          ctx.lineTo(34 + t * 16, 12);
          ctx.closePath();
          ctx.fill();
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }

        // Big Expressive Cartoon Toy Eye
        ctx.beginPath();
        ctx.arc(16, -22, 14, 0, Math.PI * 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(19, -22, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = PAL.ink;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(16, -25, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = PAL.cream;
        ctx.fill();

        // Fierce cartoon brow ridge when roaring
        if (dino.roarTimer > 0) {
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(2, -38);
          ctx.lineTo(28, -30);
          ctx.stroke();
        }

        ctx.restore(); // end head
        ctx.restore(); // end dino
      }

      function drawDinoLeg(ox, oy, angle, fillCol, shadeCol, isBack) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(angle);

        // Chunky thigh & shin
        fillStrokeRR(-22, -16, 44, 62, 18, fillCol, 5);
        // Chunky flat toy foot with 3 cream claws
        fillStrokeRR(-16, 42, 54, 24, 10, fillCol, 5);

        // Cream toe claws
        ctx.fillStyle = PAL.cream;
        for (let c = 0; c < 2; c++) {
          ctx.beginPath();
          ctx.arc(34 + c * 4, 58, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }

        // Toy hip joint screw/rivet on front leg
        if (!isBack) {
          ctx.beginPath();
          ctx.arc(0, 2, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = shadeCol;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
        }
        ctx.restore();
      }

      function drawEffects() {
        var skipRings = TRANSPARENT;
        // Stomp dust puffs
        for (const p of dustPuffs) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life / 0.45);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = PAL.cream;
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          ctx.restore();
        }

        // Comic ROAR! sound wave rings & burst badge
        for (const r of (skipRings ? [] : roarRings)) {
          const alpha = Math.max(0, r.life / 0.75);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = PAL.gold;
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, r.dir > 0 ? -0.7 : Math.PI - 0.7, r.dir > 0 ? 0.7 : Math.PI + 0.7);
          ctx.stroke();

          if (r.life > 0.25) {
            ctx.font = "900 28px Inter, sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 6;
            ctx.strokeStyle = PAL.ink;
            ctx.strokeText("ROAR!!", r.x + r.dir * 52, r.y - 24);
            ctx.fillStyle = PAL.gold;
            ctx.fillText("ROAR!!", r.x + r.dir * 52, r.y - 24);
          }
          ctx.restore();
        }
      }

      function update(dt) {
        if (dino.shelfShake > 0) dino.shelfShake = Math.max(0, dino.shelfShake - dt);
        if (dino.turboTimer > 0) {
          dino.turboTimer = Math.max(0, dino.turboTimer - dt);
          if (dino.turboTimer === 0) updateStatus();
        }

        if (dino.roarTimer > 0) {
          dino.roarTimer = Math.max(0, dino.roarTimer - dt);
          dino.jawOpen += (1.0 - dino.jawOpen) * Math.min(1, dt * 14);
          if (dino.roarTimer === 0) {
            dino.nextAutoRoar = 3.2 + Math.random() * 2.2;
            updateStatus();
          }
        } else {
          dino.jawOpen += (0.08 - dino.jawOpen) * Math.min(1, dt * 10);

          if (autoStomp) {
            const spd = dino.turboTimer > 0 ? 1.85 : 1.0;
            dino.walkPhase += dt * 7.2 * spd;
            dino.keyAngle += dt * 6.5 * spd;
            if (!TRANSPARENT) dino.x += dino.dir * dt * 86 * spd;

            // Footstep stomp detection
            const sgn = Math.sin(dino.walkPhase) >= 0 ? 1 : -1;
            if (sgn !== dino.lastStepSign) {
              dino.lastStepSign = sgn;
              dino.shelfShake = 0.09;
              spawnDust(dino.x + dino.dir * 8);
              playSound("stomp");
            }

            // Patrol bounce at shelf margins
            // in a locker it paces a short stretch of the bay floor instead of the whole shelf
            var lo = TRANSPARENT ? 350 : 210, hi = TRANSPARENT ? 590 : W - 210;
            if (dino.x > hi) dino.dir = -1;
            if (dino.x < lo) dino.dir = 1;

            dino.nextAutoRoar -= dt;
            if (dino.nextAutoRoar <= 0) {
              triggerRoar();
            }
          }
        }

        for (let i = dustPuffs.length - 1; i >= 0; i--) {
          dustPuffs[i].x += dustPuffs[i].vx * dt;
          dustPuffs[i].y += dustPuffs[i].vy * dt;
          dustPuffs[i].life -= dt;
          if (dustPuffs[i].life <= 0) dustPuffs.splice(i, 1);
        }

        for (let i = roarRings.length - 1; i >= 0; i--) {
          roarRings[i].r += dt * 130;
          roarRings[i].life -= dt;
          if (roarRings[i].life <= 0) roarRings.splice(i, 1);
        }
      }


      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawBackdropAndShelf();
        drawTRexToy(performance.now() / 1000);
        drawEffects();
      }
      function frame(ts) {
        if (!loopOn) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function counts() {
      return { name: COLORS[colorIdx].name, state: dino.roarTimer > 0 ? 'roar' : dino.turboTimer > 0 ? 'turbo' : autoStomp ? 'stomp' : 'standby' };
    }
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      if (soundOn) initAudio();
      triggerRoar();
    }
    window.addEventListener('keydown', onKeyDown);

    return {
      start: function () { if (loopOn) return; loopOn = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { loopOn = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return loopOn; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) {
        if (name === 'roar') { if (soundOn) initAudio(); triggerRoar(); return {}; }
        if (name === 'wind') { if (soundOn) initAudio(); triggerWindUp(); return {}; }
        if (name === 'color') { colorIdx = (colorIdx + 1) % COLORS.length; updateStatus(); return { label: 'Color: ' + COLORS[colorIdx].name, cls: { Green: 'g', Red: 'r', Purple: 'p', Gold: '' }[COLORS[colorIdx].name] }; }
        if (name === 'auto') { autoStomp = !autoStomp; updateStatus(); return { label: 'Auto Stomp: ' + (autoStomp ? 'ON' : 'OFF'), pressed: autoStomp }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); triggerRoar(); },   // a click on the toy makes it roar
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Miniature bonsai lumberjack and sawmill (Lee Galt's locker)
  // Drawing code: docs/design-handoff/live/bonsai-sawmill-source.html, unchanged except where marked
  // (no wall or bench in a locker, DOM wiring replaced by the API below).
  // ===========================================================================
  var SAW_CROP = { x: 10, y: 112, w: 920, h: 363 };   // bonsai, mill and lumber shed with their shadows
  var SAW_FULL = { x: 0, y: 0, w: 960, h: 560 };

  function createBonsaiSawmill(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var raf = 0, lastTs = 0, keysOn = false, loopOn = false;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || SAW_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    // ---- the prototype ----
      const PAL = {
        ink: "#1B1208",
        frame: "#4B525A",
        frameDark: "#353B42",
        wall: "#8A929A",
        wallShade: "#6B737B",
        wood: "#7A5E48",
        woodShade: "#574131",
        trophyWood: "#A86434",
        trophyWoodShade: "#78431F",
        plankLight: "#E5C694",
        gold: "#E8B238",
        goldShade: "#B8821B",
        cream: "#F7F1E3",
        white: "#EAE6DC",
        blue: "#2E6BB0",
        blueShade: "#1E4B7F",
        red: "#C83E37",
        redShade: "#8F2722",
        green: "#3B7A52",
        greenShade: "#265437",
        greenLight: "#5B9E6D"
      };

      const W = 960;
      const H = 560;
      const FLOOR_Y = 456;

      // Key Horizontal Stations along the Walnut Bench
      const X_BONSAI_BASE = 158;
      const X_MILL = 508;
      const X_SHED = 716;

      function getLimbRatio() {
        // Shrinks smoothly from 1.0 (0 planks) down to ~0.16 (12 planks) as he saws it away
        const baseUsed = Math.min(12, worker.planksStored) / 12;
        const activeCut = worker.stage === "sawing" ? (Math.min(2.2, worker.stageTimer) / 2.2) * (1 / 12) : 0;
        return Math.max(0.14, 1.0 - (baseUsed + activeCut) * 0.86);
      }

      function getLimbTipX() {
        // Branch extends from +24 to +108 relative to bonsai trunk center
        return 24 + 84 * getLimbRatio();
      }

      function getSawStandX() {
        // Worker steps right up to the current cut tip of the shrinking limb
        return X_BONSAI_BASE + getLimbTipX() + 34;
      }

      const SPEEDS = [
        { name: "Normal", mult: 1.0 },
        { name: "Turbo", mult: 1.85 },
        { name: "Chill", mult: 0.6 }
      ];

      let speedIdx = 0;
      let running = true;
      let soundOn = false;
      let audioCtx = null;
      let animId = null;
      let lastTime = 0;
      let simTime = 0;

      // Miniature Lumberjack State Machine
      // Stages: "sawing" -> "carry_log" -> "milling" -> "carry_plank" -> "storing" -> "return"
      const worker = {
        stage: "sawing",
        stageTimer: 0,
        x: 278,
        dir: -1, // -1 facing bonsai, +1 facing mill/shed
        walkPhase: 0,
        carrying: "none", // "none" | "log" | "plank"
        bladeAngle: 0,
        millProgress: 0,
        planksStored: 3,
        totalMilled: 3,
        sawSoundTimer: 0
      };

      let chips = [];

      function initAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume();
        }
      }

      function playSound(kind) {
        if (!soundOn || !audioCtx) return;
        const now = audioCtx.currentTime;
        if (kind === "saw") {
          const bufSize = Math.floor(audioCtx.sampleRate * 0.11);
          const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < bufSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
          }
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          const flt = audioCtx.createBiquadFilter();
          flt.type = "bandpass";
          flt.frequency.setValueAtTime(1400, now);
          const g = audioCtx.createGain();
          g.gain.setValueAtTime(0.08, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          src.connect(flt);
          flt.connect(g);
          g.connect(audioCtx.destination);
          src.start(now);
        } else if (kind === "mill") {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(290, now);
          osc.frequency.linearRampToValueAtTime(360, now + 0.14);
          g.gain.setValueAtTime(0.06, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.connect(g);
          g.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.15);
        } else if (kind === "stack") {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
          g.gain.setValueAtTime(0.14, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          osc.connect(g);
          g.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 0.1);
        }
      }

      function spawnSawdust(x, y, count, includeLeaf) {
        for (let i = 0; i < count; i++) {
          const isLeaf = includeLeaf && i === 0 && Math.random() < 0.45;
          chips.push({
            x: x + (Math.random() - 0.5) * 14,
            y: y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 110,
            vy: -55 - Math.random() * 85,
            r: isLeaf ? 5.5 : (2.5 + Math.random() * 2.5),
            col: isLeaf ? PAL.greenLight : (i % 2 === 0 ? PAL.gold : PAL.cream),
            life: 0.75 + Math.random() * 0.3
          });
        }
      }

      function updateStatus() {
        // (was DOM text and a status dot; now reported through onChange)
        if (onChange) onChange(counts());
      }

      function jumpNextStage() {
        if (worker.stage === "sawing" || worker.stage === "return") {
          worker.stage = "milling";
          worker.x = X_MILL;
          worker.dir = 1;
          worker.carrying = "none";
          worker.millProgress = 0;
          worker.stageTimer = 0;
        } else if (worker.stage === "carry_log" || worker.stage === "milling") {
          worker.stage = "storing";
          worker.x = X_SHED;
          worker.dir = 1;
          worker.carrying = "plank";
          worker.stageTimer = 0;
        } else {
          worker.stage = "sawing";
          worker.x = getSawStandX();
          worker.dir = -1;
          worker.carrying = "none";
          worker.stageTimer = 0;
        }
        updateStatus();
      }

      function roundRectPath(x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      }

      function fillStrokeRR(x, y, w, h, r, fill, lw) {
        roundRectPath(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (lw > 0) {
          ctx.lineWidth = lw;
          ctx.strokeStyle = PAL.ink;
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      function drawBackdropAndShelf() {
        if (TRANSPARENT) return;   // the locker picture supplies the wall and the floor
        // Trophy Room Wall Backdrop
        ctx.fillStyle = "#24332A";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1D2A22";
        ctx.fillRect(0, 0, W, 444);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, 444, W, 4);

        // Walnut Trophy Room Workbench / Shelf
        ctx.fillStyle = PAL.wood;
        ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
        ctx.fillStyle = PAL.woodShade;
        ctx.fillRect(0, FLOOR_Y + 46, W, H - FLOOR_Y);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(0, FLOOR_Y, W, 5);
        ctx.fillRect(0, FLOOR_Y + 44, W, 4);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(26, FLOOR_Y + 7, 144, 5);
      }

      // 1. Lush Potted Bonsai Tree (Left)
      function drawBonsaiTree(time) {
        const px = 158;
        const py = FLOOR_Y;
        const wobble = worker.stage === "sawing" ? Math.sin(time * 24) * 2.5 : Math.sin(time * 1.5) * 0.6;

        // Flat shadow under bonsai pot
        ctx.beginPath();
        ctx.ellipse(px, py + 5, 98, 12, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.32)";
        ctx.fill();

        // Gnarled Winding Bonsai Trunk & Branches
        ctx.save();
        ctx.translate(px, py - 56);

        // Main S-curved trunk
        ctx.beginPath();
        ctx.moveTo(-24, 10);
        ctx.quadraticCurveTo(-48, -68, -6 + wobble, -124);
        ctx.quadraticCurveTo(32 + wobble, -172, -14 + wobble, -228);
        ctx.lineTo(14 + wobble, -226);
        ctx.quadraticCurveTo(58 + wobble, -168, 22 + wobble, -112);
        ctx.quadraticCurveTo(-8, -62, 24, 10);
        ctx.closePath();
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Lower Right Harvest Branch (slowly deteriorates as he saws away, resets with stack!)
        const ratio = getLimbRatio();
        const tipX = 24 + 84 * ratio;
        const midX = 18 + (tipX - 18) * 0.55;
        const tipY = -58 + (1 - ratio) * 4 + wobble;
        ctx.beginPath();
        ctx.moveTo(18, -62);
        ctx.quadraticCurveTo(midX, -70 + wobble, tipX, tipY);
        ctx.lineTo(tipX - 2, tipY + 16);
        ctx.quadraticCurveTo(midX, -52 + wobble, 14, -40);
        ctx.closePath();
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();
        ctx.stroke();

        // Fresh-cut light wood end-grain stub at the sawed tip!
        ctx.beginPath();
        ctx.ellipse(tipX - 1, tipY + 8, 4.5, 8, 0.08, 0, Math.PI * 2);
        ctx.fillStyle = PAL.plankLight;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Tiny green sprig on the tip while the limb is still mostly intact
        if (ratio > 0.62) {
          drawFoliageCloud(tipX + 6, tipY - 10, 18 * ratio, 10 * ratio);
        }

        // Left upper branch
        ctx.beginPath();
        ctx.moveTo(-16 + wobble, -138);
        ctx.quadraticCurveTo(-68 + wobble, -158, -94 + wobble, -144);
        ctx.lineTo(-90 + wobble, -128);
        ctx.quadraticCurveTo(-56 + wobble, -140, -10 + wobble, -122);
        ctx.closePath();
        ctx.fillStyle = PAL.trophyWood;
        ctx.fill();
        ctx.stroke();

        // Fluffy Layered Cel-Shaded Green Foliage Clouds!
        drawFoliageCloud(-86 + wobble, -152, 54, 28);
        drawFoliageCloud(4 + wobble, -242, 74, 36);
        drawFoliageCloud(66 + wobble, -174, 52, 26);

        ctx.restore();

        // Chunky Blue Ceramic Bonsai Pot
        ctx.beginPath();
        ctx.moveTo(px - 88, py - 58);
        ctx.lineTo(px + 88, py - 58);
        ctx.lineTo(px + 72, py);
        ctx.lineTo(px - 72, py);
        ctx.closePath();
        ctx.fillStyle = PAL.blue;
        ctx.fill();
        // Lower-right cel shadow on pot
        ctx.save();
        ctx.clip();
        ctx.fillStyle = PAL.blueShade;
        ctx.fillRect(px + 34, py - 60, 60, 64);
        ctx.fillRect(px - 90, py - 14, 180, 18);
        ctx.restore();
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Top lip rim of bonsai pot
        fillStrokeRR(px - 96, py - 70, 192, 18, 6, PAL.blue, 4.5);
        ctx.fillStyle = PAL.cream;
        roundRectPath(px - 84, py - 65, 58, 5, 2.5);
        ctx.fill();
      }

      function drawFoliageCloud(cx, cy, rx, ry) {
        const puffs = [
          [cx - rx * 0.46, cy + 6, rx * 0.54, ry * 0.72],
          [cx + rx * 0.46, cy + 6, rx * 0.54, ry * 0.72],
          [cx, cy, rx, ry]
        ];
        // Outer ink outline pass
        for (const [px, py, prx, pry] of puffs) {
          ctx.beginPath();
          ctx.ellipse(px, py, prx + 4.5, pry + 4.5, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.ink;
          ctx.fill();
        }
        // Merged flat green fill pass
        for (const [px, py, prx, pry] of puffs) {
          ctx.beginPath();
          ctx.ellipse(px, py, prx, pry, 0, 0, Math.PI * 2);
          ctx.fillStyle = PAL.green;
          ctx.fill();
        }

        // Lower cel shadow arc
        ctx.beginPath();
        ctx.ellipse(cx + 8, cy + ry * 0.42, rx * 0.8, ry * 0.38, 0, 0, Math.PI);
        ctx.fillStyle = PAL.greenShade;
        ctx.fill();

        // Upper-left light green highlight puff
        ctx.beginPath();
        ctx.ellipse(cx - rx * 0.3, cy - ry * 0.42, rx * 0.32, ry * 0.28, -0.2, 0, Math.PI * 2);
        ctx.fillStyle = PAL.greenLight;
        ctx.fill();
      }

      // 2. Miniature Circular Sawmill Station (Center)
      function drawMiniSawmill() {
        const mx = X_MILL + 34;
        const my = FLOOR_Y;

        // Shadow under sawmill bench
        ctx.beginPath();
        ctx.ellipse(mx, my + 5, 86, 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.3)";
        ctx.fill();

        // Spinning Steel Circular Saw Blade (peeking above table!)
        const bx = mx + 8;
        const by = my - 72;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(worker.bladeAngle);
        ctx.beginPath();
        const teeth = 14;
        for (let i = 0; i < teeth * 2; i++) {
          const ang = (i / (teeth * 2)) * Math.PI * 2;
          const r = i % 2 === 0 ? 32 : 24;
          const tx = Math.cos(ang) * r;
          const ty = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        }
        ctx.closePath();
        ctx.fillStyle = PAL.wall;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Center brass arbor nut
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Log / Plank actively feeding through the spinning blade during milling!
        if (worker.stage === "milling") {
          const prog = worker.millProgress;
          const lx = mx - 54 + prog * 68;
          // Raw log left of blade
          if (prog < 0.85) {
            fillStrokeRR(lx, my - 88, 52 * (1 - prog * 0.5), 18, 6, PAL.trophyWood, 3.2);
          }
          // Fresh milled light plank emerging right of blade!
          if (prog > 0.25) {
            fillStrokeRR(mx + 12, my - 84, Math.min(54, (prog - 0.2) * 76), 13, 3, PAL.plankLight, 3);
          }
        }

        // Sawmill Workbench Legs & Frame
        fillStrokeRR(mx - 64, my - 66, 16, 66, 4, PAL.frame, 4);
        fillStrokeRR(mx + 48, my - 66, 16, 66, 4, PAL.frameDark, 4);
        // Cross brace + little red motor box
        fillStrokeRR(mx - 50, my - 36, 100, 14, 4, PAL.frameDark, 3.5);
        fillStrokeRR(mx - 28, my - 56, 48, 28, 6, PAL.red, 3.5);
        // Tabletop deck
        fillStrokeRR(mx - 76, my - 74, 152, 16, 5, PAL.wall, 4.5);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(mx - 66, my - 70, 44, 4);
      }

      // 3. Miniature Roofed Lumber Shed & Growing Plank Stack (Right)
      function drawLumberShed() {
        const sx = 824;
        const sy = FLOOR_Y;

        // Shadow under shed
        ctx.beginPath();
        ctx.ellipse(sx, sy + 5, 96, 11, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.3)";
        ctx.fill();

        // Back wall timber posts
        fillStrokeRR(sx - 76, sy - 168, 16, 168, 4, PAL.woodShade, 4.5);
        fillStrokeRR(sx + 60, sy - 168, 16, 168, 4, PAL.woodShade, 4.5);
        // Raised wooden pallet floor
        fillStrokeRR(sx - 82, sy - 18, 164, 18, 5, PAL.trophyWood, 4.5);

        // Neatly Stacked Milled Planks (grows live!)
        const count = Math.min(12, worker.planksStored);
        for (let i = 0; i < count; i++) {
          const row = Math.floor(i / 2);
          const col = i % 2;
          const px = sx - 64 + col * 66;
          const py = sy - 34 - row * 16;
          fillStrokeRR(px, py, 60, 14, 3, PAL.plankLight, 3);
          // End grain cel shade
          ctx.fillStyle = PAL.trophyWood;
          ctx.fillRect(px + 46, py + 2, 11, 10);
        }

        // Pitched Crimson Lumber Shed Roof
        ctx.beginPath();
        ctx.moveTo(sx - 98, sy - 160);
        ctx.lineTo(sx, sy - 224);
        ctx.lineTo(sx + 98, sy - 160);
        ctx.lineTo(sx + 84, sy - 146);
        ctx.lineTo(sx, sy - 200);
        ctx.lineTo(sx - 84, sy - 146);
        ctx.closePath();
        ctx.fillStyle = PAL.red;
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = PAL.ink;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Roof upper-left highlight stripe
        ctx.strokeStyle = PAL.cream;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx - 76, sy - 168);
        ctx.lineTo(sx - 18, sy - 206);
        ctx.stroke();
      }

      // 4. Adorable Miniature Lumberjack Guy!
      function drawMiniLumberjack(time) {
        const isWalking = worker.stage === "carry_log" || worker.stage === "carry_plank" || worker.stage === "return";
        const stride = isWalking ? Math.sin(worker.walkPhase) * 10 : 0;
        const bob = isWalking ? Math.abs(Math.sin(worker.walkPhase)) * -5 : 0;

        // Ground shadow under tiny guy
        ctx.beginPath();
        ctx.ellipse(worker.x, FLOOR_Y + 4, 24, 6, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(27, 18, 8, 0.32)";
        ctx.fill();

        ctx.save();
        ctx.translate(worker.x, FLOOR_Y - 56 + bob);
        ctx.scale(worker.dir, 1);

        // Legs & Tiny Work Boots
        fillStrokeRR(-12 + stride * 0.6, 22, 11, 24, 4, PAL.blueShade, 3.2);
        fillStrokeRR(-14 + stride * 0.6, 42, 16, 12, 4, PAL.woodShade, 3.2);

        fillStrokeRR(2 - stride * 0.6, 22, 11, 24, 4, PAL.blue, 3.2);
        fillStrokeRR(1 - stride * 0.6, 42, 16, 12, 4, PAL.woodShade, 3.2);

        // Red Plaid Flannel Torso
        fillStrokeRR(-16, -12, 32, 38, 9, PAL.red, 3.8);
        // Plaid grid accent lines
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, 4);
        ctx.lineTo(14, 4);
        ctx.moveTo(0, -10);
        ctx.lineTo(0, 24);
        ctx.stroke();

        // Blue Denim Overall Straps
        ctx.fillStyle = PAL.blue;
        ctx.fillRect(-10, -10, 5, 34);
        ctx.fillRect(5, -10, 5, 34);

        // Head & Expressive Cartoon Face
        ctx.beginPath();
        ctx.arc(0, -26, 17, 0, Math.PI * 2);
        ctx.fillStyle = "#F0C5A2";
        ctx.fill();
        ctx.lineWidth = 3.8;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();

        // Friendly beard & smile
        ctx.beginPath();
        ctx.arc(2, -22, 12, 0.1 * Math.PI, 0.85 * Math.PI);
        ctx.fillStyle = PAL.trophyWoodShade;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Eyes
        ctx.fillStyle = PAL.ink;
        ctx.beginPath();
        ctx.arc(6, -29, 2.8, 0, Math.PI * 2);
        ctx.fill();

        // Chunky Gold Lumberjack Hard Hat!
        ctx.beginPath();
        ctx.arc(0, -34, 18, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = PAL.gold;
        ctx.fill();
        ctx.lineWidth = 3.6;
        ctx.strokeStyle = PAL.ink;
        ctx.stroke();
        fillStrokeRR(-21, -36, 44, 7, 3.5, PAL.gold, 3.2);
        ctx.fillStyle = PAL.cream;
        ctx.fillRect(-12, -45, 10, 4);

        // Animated Arms + Tool / Carried Wood!
        if (worker.stage === "sawing") {
          const sawStroke = Math.sin(time * 18) * 14;
          // Arm pushing/pulling hand saw
          fillStrokeRR(2 + sawStroke * 0.4, -4, 24, 11, 5, PAL.red, 3.2);
          // Hand Saw Blade + Wooden Handle
          ctx.save();
          ctx.translate(22 + sawStroke, -2);
          fillStrokeRR(-6, -6, 14, 14, 4, PAL.trophyWood, 3);
          ctx.beginPath();
          ctx.moveTo(8, -4);
          ctx.lineTo(44, -10);
          ctx.lineTo(44, 2);
          ctx.lineTo(8, 4);
          ctx.closePath();
          ctx.fillStyle = PAL.wall;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          ctx.restore();
        } else if (worker.carrying === "log") {
          // Hoisting chunky bonsai log proudly overhead!
          fillStrokeRR(-10, -52, 11, 44, 5, PAL.red, 3.2);
          fillStrokeRR(6, -52, 11, 44, 5, PAL.red, 3.2);
          fillStrokeRR(-30, -68, 64, 19, 7, PAL.trophyWood, 3.8);
          ctx.fillStyle = PAL.plankLight;
          ctx.beginPath();
          ctx.ellipse(32, -58.5, 4, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (worker.carrying === "plank") {
          // Carrying neat fresh milled plank!
          fillStrokeRR(-2, -10, 18, 12, 5, PAL.red, 3.2);
          fillStrokeRR(-18, -22, 64, 14, 3.5, PAL.plankLight, 3.5);
        } else {
          // Swinging arm during walk/milling
          const sw = Math.sin(time * 12) * 0.35;
          ctx.save();
          ctx.translate(2, -2);
          ctx.rotate(sw);
          fillStrokeRR(-5, 0, 12, 24, 5, PAL.red, 3.2);
          ctx.restore();
        }

        ctx.restore();
      }

      function drawSawdustChips() {
        for (const c of chips) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, c.life / 0.8);
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
          ctx.fillStyle = c.col;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = PAL.ink;
          ctx.stroke();
          ctx.restore();
        }
      }

      function update(dt) {
        const mult = SPEEDS[speedIdx].mult;
        const sdt = dt * mult;
        simTime += sdt;

        // Update sawdust particles
        for (let i = chips.length - 1; i >= 0; i--) {
          const c = chips[i];
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.vy += 240 * dt;
          c.life -= dt;
          if (c.life <= 0 || c.y > FLOOR_Y) chips.splice(i, 1);
        }

        if (!running) return;

        // Sawmill blade spins fast while milling, idles gently otherwise
        worker.bladeAngle += sdt * (worker.stage === "milling" ? 18 : 2.5);
        worker.stageTimer += sdt;

        if (worker.stage === "sawing") {
          worker.dir = -1;
          worker.x = getSawStandX();
          worker.carrying = "none";
          worker.sawSoundTimer -= sdt;
          if (worker.sawSoundTimer <= 0) {
            worker.sawSoundTimer = 0.28;
            spawnSawdust(X_BONSAI_BASE + getLimbTipX(), FLOOR_Y - 108, 3, true);
            playSound("saw");
          }
          if (worker.stageTimer >= 2.2) {
            worker.stage = "carry_log";
            worker.stageTimer = 0;
            worker.carrying = "log";
            worker.dir = 1;
            updateStatus();
          }
        } else if (worker.stage === "carry_log") {
          worker.dir = 1;
          worker.walkPhase += sdt * 11;
          worker.x += sdt * 124;
          if (worker.x >= X_MILL) {
            worker.x = X_MILL;
            worker.stage = "milling";
            worker.stageTimer = 0;
            worker.carrying = "none";
            worker.millProgress = 0;
            updateStatus();
          }
        } else if (worker.stage === "milling") {
          worker.dir = 1;
          worker.millProgress = Math.min(1, worker.stageTimer / 1.9);
          worker.sawSoundTimer -= sdt;
          if (worker.sawSoundTimer <= 0) {
            worker.sawSoundTimer = 0.16;
            spawnSawdust(X_MILL + 42, FLOOR_Y - 82, 4, false);
            playSound("mill");
          }
          if (worker.stageTimer >= 1.9) {
            worker.stage = "carry_plank";
            worker.stageTimer = 0;
            worker.carrying = "plank";
            updateStatus();
          }
        } else if (worker.stage === "carry_plank") {
          worker.dir = 1;
          worker.walkPhase += sdt * 11;
          worker.x += sdt * 130;
          if (worker.x >= X_SHED) {
            worker.x = X_SHED;
            worker.stage = "storing";
            worker.stageTimer = 0;
            updateStatus();
          }
        } else if (worker.stage === "storing") {
          if (worker.stageTimer >= 0.45 && worker.carrying === "plank") {
            worker.carrying = "none";
            if (worker.planksStored >= 12) {
              worker.planksStored = 1;
              // Fresh regrow leaf burst on the bonsai limb when stack resets!
              spawnSawdust(X_BONSAI_BASE + 92, FLOOR_Y - 114, 10, true);
            } else {
              worker.planksStored += 1;
            }
            worker.totalMilled += 1;
            playSound("stack");
            updateStatus();
          }
          if (worker.stageTimer >= 0.95) {
            worker.stage = "return";
            worker.stageTimer = 0;
            worker.dir = -1;
            updateStatus();
          }
        } else if (worker.stage === "return") {
          worker.dir = -1;
          worker.walkPhase += sdt * 12;
          worker.x -= sdt * 155;
          const targetX = getSawStandX();
          if (worker.x <= targetX) {
            worker.x = targetX;
            worker.stage = "sawing";
            worker.stageTimer = 0;
            updateStatus();
          }
        }
      }


      function render() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
        ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
        drawBackdropAndShelf();
        drawBonsaiTree(simTime);
        drawMiniSawmill();
        drawLumberShed();
        drawMiniLumberjack(simTime);
        drawSawdustChips();
      }
      function frame(ts) {
        if (!loopOn) return;
        var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
        lastTs = ts;
        update(dt);
        render();
        raf = requestAnimationFrame(frame);
      }

    // ---- wrapper API ----
    function counts() { return { stage: worker.stage, running: running, planks: worker.planksStored }; }
    function togglePause() {
      running = !running; updateStatus();
      return { label: running ? 'Pause' : 'Resume', pressed: running };
    }
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      var r = togglePause();
      var b = document.querySelector('.gntc-tankbar [data-a="pause"]');
      if (b) b.textContent = r.label;
    }
    window.addEventListener('keydown', onKeyDown);

    return {
      start: function () { if (loopOn) return; loopOn = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { loopOn = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return loopOn; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) {
        if (name === 'step') { if (soundOn) initAudio(); jumpNextStage(); return {}; }
        if (name === 'speed') { speedIdx = (speedIdx + 1) % SPEEDS.length; return { label: 'Speed: ' + SPEEDS[speedIdx].name }; }
        if (name === 'clear') {
          worker.planksStored = 0;
          spawnSawdust(X_BONSAI_BASE + 92, FLOOR_Y - 114, 10, true);
          if (soundOn) { initAudio(); playSound('stack'); }
          updateStatus();
          return {};
        }
        if (name === 'pause') return togglePause();
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: function () { if (soundOn) initAudio(); jumpNextStage(); },   // a click jumps to the next stage
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Boxing robots (Rex's locker)
  // Five drawings from docs/design-handoff/live/boxing-robots-source.gif (tools/build_boxing_robots.py), played with the
  // timing of the GIF: three rounds of jabs, then the knockout. In the full view either robot can be made to punch.
  // ===========================================================================
  var ROBOTS_CROP = { x: 0, y: 0, w: 512, h: 281 };    // the size of the GIF
  var ROBOTS_FULL = { x: 0, y: 0, w: 960, h: 560 };
  var ROBOTS_SRC = 'img/trophy-case/live/boxing-robots.webp';

  function createBoxingRobots(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var raf = 0, lastTs = 0, loopOn = false, keysOn = false;
    var GUARD = 0, RED = 1, BLUE = 2, KO = 3, WIN = 4;
    var W = 512, H = 281;
    // [drawing, seconds, shift x, shift y]
    var KNOCKOUT = [[KO, 0.07, 2, -1], [KO, 0.07, -1, 1], [KO, 0.11], [WIN, 1.1]];
    var FIGHT = [[GUARD, 0.42], [RED, 0.15], [GUARD, 0.12], [BLUE, 0.15], [GUARD, 0.12], [RED, 0.12], [GUARD, 0.09], [BLUE, 0.12],
      [GUARD, 0.09], [RED, 0.1], [GUARD, 0.08]].concat(KNOCKOUT);
    var script = FIGHT, step = 0, pose = GUARD, left = FIGHT[0][1], playing = true, auto = true, knockouts = 0, soundOn = false, audioCtx = null;
    var img = new Image(), ready = false;
    img.onload = function () { ready = true; if (!loopOn) render(); };
    img.src = ROBOTS_SRC;

    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || ROBOTS_CROP;
      TRANSPARENT = !!transparent;
      var s = scale || 1;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
    }

    // ---- sound ----
    function initAudio() {
      if (!audioCtx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    }
    function tone(from, to, at, len, vol, type) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + len);
      g.gain.setValueAtTime(vol, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + len);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(at); o.stop(at + len + 0.02);
    }
    function hit(p) {
      if (!soundOn || !audioCtx) return;
      var now = audioCtx.currentTime;
      if (p === RED || p === BLUE) { tone(320, 120, now, 0.06, 0.07, 'square'); return; }
      tone(180, 50, now, 0.16, 0.14, 'square');                                             // the knockout, the spring, the bell
      tone(260, 1100, now + 0.1, 0.28, 0.05, 'sawtooth');
      [0.45, 0.68, 0.91].forEach(function (t) { tone(1180, 1170, now + t, 0.4, 0.06, 'triangle'); });
    }

    // ---- the fight ----
    function changed() { if (onChange) onChange(counts()); }
    function show(i) {
      var was = pose;
      step = i;
      pose = script[i][0];
      left = script[i][1];
      if (pose === was) return;
      if (pose === RED || pose === BLUE || pose === KO) hit(pose);
      if (pose === KO) knockouts++;
      changed();
    }
    function play(list) { script = list; playing = true; show(0); }
    function jab(p) { play([[p, 0.16], [GUARD, 0.7]]); }
    function update(dt) {
      if (!playing) return;
      left -= dt;
      if (left > 0) return;
      if (step + 1 < script.length) show(step + 1);
      else if (auto) play(FIGHT);
      else { playing = false; if (pose !== GUARD) { script = [[GUARD, 0]]; show(0); } }
    }

    // ---- drawing ----
    function drawRoom() {
      var floor = 400, i;
      ctx.fillStyle = '#7F8990'; ctx.fillRect(0, 0, 960, floor);
      ctx.strokeStyle = '#4B525A'; ctx.lineWidth = 3;
      for (i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(80 + i * 135, 0); ctx.lineTo(80 + i * 135, floor); ctx.stroke(); }
      ctx.fillStyle = '#5B626B'; ctx.fillRect(0, floor, 960, 560 - floor);
      ctx.fillStyle = '#1B1208'; ctx.fillRect(0, floor - 4, 960, 8);
    }
    function render() {
      var s = script[step], k = TRANSPARENT ? 1 : 1.78;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / crop.w, 0, 0, canvas.height / crop.h, -crop.x * canvas.width / crop.w, -crop.y * canvas.height / crop.h);
      if (!TRANSPARENT) { drawRoom(); ctx.translate((960 - W * k) / 2, 34); ctx.scale(k, k); }
      ctx.fillStyle = 'rgba(27,18,8,.32)';
      ctx.beginPath(); ctx.ellipse(258, 269, 250, 9, 0, 0, 7); ctx.fill();
      if (ready) ctx.drawImage(img, 0, s[0] * H * 2, W * 2, H * 2, s[2] || 0, s[3] || 0, W, H);
    }
    function frame(ts) {
      if (!loopOn) return;
      var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;
      update(dt);
      render();
      raf = requestAnimationFrame(frame);
    }

    function counts() { return { pose: ['guard', 'red', 'blue', 'ko', 'win'][pose], knockouts: knockouts }; }
    function act(name) {
      if (soundOn) initAudio();
      if (name === 'red') { jab(RED); return {}; }
      if (name === 'blue') { jab(BLUE); return {}; }
      if (name === 'ko') { play(KNOCKOUT.concat([[GUARD, 0.7]])); return {}; }
      if (name === 'auto') { auto = !auto; if (auto && !playing) play(FIGHT); return { label: 'Auto Fight: ' + (auto ? 'ON' : 'OFF'), pressed: auto }; }
      if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
      return {};
    }
    function onKeyDown(e) {
      if (!keysOn) return;
      var name = { Space: 'ko', ArrowLeft: 'red', ArrowRight: 'blue' }[e.code];
      if (!name) return;
      e.preventDefault();
      act(name);
    }
    window.addEventListener('keydown', onKeyDown);
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    return {
      start: function () { if (loopOn) return; loopOn = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { loopOn = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return loopOn; },
      enableKeys: function (on) { keysOn = !!on; },
      act: act,
      dropAt: function (clientX) {                      // a click on a robot makes that one punch
        var r = canvas.getBoundingClientRect();
        act(clientX < r.left + r.width / 2 ? 'red' : 'blue');
      },
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // Toy train (Ian's locker). The engine is a sprite (tools/build_train.py); its wheels, connecting rod and steam are drawn
  // moving on top. In the locker it waits by the plants, then runs along the front of the floor, leaves on the left and
  // comes back from the right. The full view is the same train, larger, on a track.
  // Engine coordinates below are the pixels of docs/design-handoff/live/toy-train-source.webp.
  // ===========================================================================
  var TRAIN_CROP = { x: 0, y: 0, w: 960, h: 398 };     // the locker floor, wall to wall (ART_LIVE.ian)
  var TRAIN_FULL = { x: 0, y: 0, w: 960, h: 560 };
  var TRAIN_SRC = 'img/trophy-case/live/toy-train.webp';
  var TRAIN_TOP = 150;                                 // the sprite starts at this row of the source
  // zoom, where it waits (engine middle, wheel line), how far the floor line drops per pixel to the left, top speed, acceleration
  var TRAIN_IN_LOCKER = { zoom: 0.44, x: 768, y: 359, slope: 0.045, top: 250, acc: 110 };
  var TRAIN_IN_FULL = { zoom: 1.02, x: 520, y: 470, slope: 0.285, top: 420, acc: 170 };

  function createToyTrain(canvas, opts) {
    opts = opts || {};
    var ctx, crop, TRANSPARENT = !!opts.transparent, onChange = opts.onChange || null;
    var raf = 0, lastTs = 0, loopOn = false, keysOn = false;
    var INK = '#1B1208', GOLD = '#F6C244', BLUE = '#2E9BCB', DARK = '#3B3B3B';
    var MID = 210, HALF = 210, WHEEL_LINE = 478;       // engine middle and half width; the wheels' height at the middle
    var SPEEDS = [{ name: 'Normal', k: 1 }, { name: 'Express', k: 1.7 }, { name: 'Easy', k: 0.6 }];
    var L = TRAIN_IN_LOCKER;
    var gone = 0, v = 0, moving = false, wait = 2.5;   // distance since the station, speed, seconds left at the station
    var turned = 0, toot = 0, sinceChug = 0, trips = 0, speedIdx = 0, auto = true, soundOn = false, audioCtx = null;
    var puffs = [], nextPuff = 0;
    var img = new Image(), ready = false;
    img.onload = function () { ready = true; if (!loopOn) render(); };
    img.src = TRAIN_SRC;

    function lap() { return crop.w + 2 * HALF * L.zoom + 40; }
    function attach(cv, cr, scale, transparent) {
      var old = crop ? lap() : 0;
      canvas = cv;
      crop = cr || TRAIN_CROP;
      TRANSPARENT = !!transparent;
      L = TRANSPARENT ? TRAIN_IN_LOCKER : TRAIN_IN_FULL;
      if (old) { gone *= lap() / old; v *= lap() / old; }
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
      puffs = [];
      for (var i = 0; i < 3; i++) addPuff(0.35 + i * 0.5);   // some steam even when nothing moves (reduced motion)
    }

    // ---- where it is ----
    function trainX() {
      var x = L.x - gone, edge = -HALF * L.zoom - 20;
      return x < edge ? x + lap() : x;
    }
    function lineY(x) { return L.y + (L.x - x) * L.slope; }
    function toScene(px, py) { var x = trainX(); return { x: x + (px - MID) * L.zoom, y: lineY(x) + (py - WHEEL_LINE) * L.zoom }; }

    function addPuff(age) {
      var p = toScene(117 + (Math.random() - 0.5) * 14, 172);
      var a = age || 0;
      puffs.push({ x: p.x + a * 16 * L.zoom, y: p.y - a * 62 * L.zoom, vx: 10 + Math.random() * 18, vy: -62 - Math.random() * 14, age: a, life: 1.7 + Math.random() * 0.5, r: 21 + Math.random() * 7 });
    }

    // ---- sound ----
    function initAudio() {
      if (!audioCtx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    }
    function tone(freq, at, len, vol, type) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, at);
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(vol, at + Math.min(0.05, len / 4));
      g.gain.exponentialRampToValueAtTime(0.001, at + len);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(at); o.stop(at + len + 0.02);
    }
    function whistle() {
      toot = 0.95;
      for (var i = 0; i < 3; i++) addPuff(i * 0.12);
      if (!soundOn || !audioCtx) return;
      var now = audioCtx.currentTime;
      [[0, 0.22], [0.3, 0.65]].forEach(function (t) { [622, 740, 932].forEach(function (f) { tone(f, now + t[0], t[1], 0.045); }); });
    }
    function chug() { if (soundOn && audioCtx) tone(95, audioCtx.currentTime, 0.07, 0.09, 'square'); }

    // ---- motion ----
    function depart() {
      whistle();
      if (!moving) { moving = true; wait = 0; }
      changed();
    }
    function changed() { if (onChange) onChange(counts()); }
    function update(dt) {
      var k = SPEEDS[speedIdx].k, before = gone;
      toot = Math.max(0, toot - dt);
      if (!moving) {
        if (auto) { wait -= dt; if (wait <= 0) depart(); }
      } else {
        var left = lap() - gone, brake = v * v / (2 * L.acc * k);
        v = left <= brake + 2 ? Math.max(14, v - L.acc * k * dt) : Math.min(L.top * k, v + L.acc * k * dt);
        gone += v * dt;
        if (gone >= lap()) { gone = 0; before = 0; v = 0; moving = false; wait = 6; trips++; changed(); }
      }
      var step = (gone - before) / L.zoom;
      turned -= Math.max(0, step) / 62;                 // the big wheel is 62 across its radius
      sinceChug += step;
      if (sinceChug > 98) { sinceChug = 0; if (moving) { chug(); addPuff(0); } }
      nextPuff -= dt;
      if (nextPuff <= 0) { if (v < 60) addPuff(0); nextPuff = toot > 0 ? 0.1 : 0.62; }
      for (var i = puffs.length - 1; i >= 0; i--) {
        var p = puffs[i];
        p.age += dt; p.x += p.vx * L.zoom * dt; p.y += p.vy * L.zoom * dt; p.vy *= 1 - 0.35 * dt;
        if (p.age >= p.life) puffs.splice(i, 1);
      }
    }

    // ---- drawing ----
    function wheel(cx, cy, rx, ry, angle, big) {
      var n = big ? 8 : 6, i, a;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(0.15); ctx.scale(rx / ry, 1); ctx.rotate(angle);
      ctx.lineWidth = big ? 2.2 : 1.6; ctx.strokeStyle = INK;
      for (i = 0; i < n; i++) {
        a = i * Math.PI * 2 / n;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, ry, a, a + Math.PI * 2 / n); ctx.closePath();
        ctx.fillStyle = i % 2 ? BLUE : DARK; ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, ry, 0, 7); ctx.lineWidth = big ? 3 : 2.4; ctx.stroke();
      ctx.restore();
    }
    function hub(cx, cy, r) {
      ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.86, r, 0.15, 0, 7);
      ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = INK; ctx.stroke();
    }
    function bar(x1, y1, x2, y2, w) {
      ctx.lineCap = 'round';
      [[w + 5, INK], [w, GOLD]].forEach(function (s) { ctx.lineWidth = s[0]; ctx.strokeStyle = s[1]; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); });
    }
    function drawTrain() {
      if (!ready) return;
      var x = trainX(), y = lineY(x);
      ctx.save();
      ctx.translate(x, y); ctx.scale(L.zoom, L.zoom); ctx.translate(-MID, -WHEEL_LINE);
      // flat shadow along the wheels
      ctx.fillStyle = 'rgba(27,18,8,.3)';
      ctx.beginPath(); ctx.moveTo(4, 492); ctx.lineTo(112, 504); ctx.lineTo(160, 503); ctx.lineTo(425, 432); ctx.lineTo(418, 408); ctx.lineTo(60, 440); ctx.closePath(); ctx.fill();
      var shake = moving ? Math.sin(turned * 4) * Math.min(1, v / 120) * 1.3 : 0;
      ctx.translate(0, shake);
      ctx.drawImage(img, 0, TRAIN_TOP, 423, 362);
      var small = turned * 62 / 24;
      [[142, 474, 15, 18], [192, 461, 15, 18], [324.5, 421, 15.5, 18.5], [383, 401.5, 17, 20]].forEach(function (w) { wheel(w[0], w[1], w[2], w[3], small + w[0], false); hub(w[0], w[1], 6); });
      wheel(260.5, 403, 38.5, 52.5, turned, true);
      // crank pin on the big wheel, and the rod that joins it to the cylinder
      var a = turned + Math.PI, c = Math.cos(0.15), s = Math.sin(0.15), lx = 30 * Math.cos(a) * 0.73, ly = 30 * Math.sin(a);
      var px = 260.5 + lx * c - ly * s, py = 403 + lx * s + ly * c;
      bar(260.5, 403, px, py, 7);
      bar(192, 414, px, py, 6);
      hub(260.5, 403, 9.5);
      ctx.beginPath(); ctx.arc(px, py, 6, 0, 7); ctx.fillStyle = GOLD; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
    }
    function drawPuffs() {
      puffs.forEach(function (p) {
        var t = p.age / p.life, left = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);     // puffs shrink away
        var r = p.r * L.zoom * (0.55 + t * 0.85) * left, o = L.zoom * 2.6 * Math.min(1, left * 2);
        var blobs = [[-0.62, 0.12, 0.66], [0.62, 0.12, 0.66], [0, -0.42, 0.74], [0, 0.3, 0.72]];
        ctx.fillStyle = INK; blobs.forEach(function (b) { ctx.beginPath(); ctx.arc(p.x + b[0] * r, p.y + b[1] * r, b[2] * r + o, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#D5F1F8'; blobs.forEach(function (b) { ctx.beginPath(); ctx.arc(p.x + b[0] * r, p.y + b[1] * r, b[2] * r, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#FBF3D0'; ctx.beginPath(); ctx.ellipse(p.x - 0.1 * r, p.y - 0.62 * r, 0.32 * r, 0.17 * r, -0.2, 0, 7); ctx.fill();
      });
    }
    function drawRoom() {
      var i, floor = 205;
      ctx.fillStyle = '#7F8990'; ctx.fillRect(0, 0, 960, floor);
      ctx.strokeStyle = '#4B525A'; ctx.lineWidth = 3;
      for (i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(80 + i * 135, 0); ctx.lineTo(80 + i * 135, floor); ctx.stroke(); }
      ctx.fillStyle = '#5B626B'; ctx.fillRect(0, floor, 960, 560 - floor);
      ctx.fillStyle = INK; ctx.fillRect(0, floor - 4, 960, 8);
      // the track: near rail under the wheels, far rail 66 engine pixels higher
      var z = L.zoom, near = function (x) { return lineY(x) + 5 * z; }, up = 66 * z;
      for (i = -2; i < 22; i++) {
        var x = i * 52, y = near(x);
        ctx.beginPath(); ctx.moveTo(x + 14, y + 12); ctx.lineTo(x - 128 * z, y - 48 * z - 14); ctx.lineTo(x - 128 * z + 24, y - 48 * z - 21); ctx.lineTo(x + 40, y + 5); ctx.closePath();
        ctx.fillStyle = '#7A5E48'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      }
      [0, -up].forEach(function (dy) {
        [[13, INK], [7, '#B9C1C7']].forEach(function (st) {
          ctx.lineWidth = st[0]; ctx.strokeStyle = st[1]; ctx.beginPath(); ctx.moveTo(-20, near(-20) + dy); ctx.lineTo(980, near(980) + dy); ctx.stroke();
        });
      });
    }
    function render() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / crop.w, 0, 0, canvas.height / crop.h, -crop.x * canvas.width / crop.w, -crop.y * canvas.height / crop.h);
      if (!TRANSPARENT) drawRoom();
      drawTrain();
      if (ready) drawPuffs();
    }
    function frame(ts) {
      if (!loopOn) return;
      var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;
      update(dt);
      render();
      raf = requestAnimationFrame(frame);
    }

    function counts() { return { moving: moving, trips: trips, speed: SPEEDS[speedIdx].name }; }
    function go() { if (soundOn) initAudio(); depart(); }
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      go();
    }
    window.addEventListener('keydown', onKeyDown);
    attach(canvas, opts.crop, opts.scale, opts.transparent);

    return {
      start: function () { if (loopOn) return; loopOn = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { loopOn = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return loopOn; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) {
        if (name === 'go') { go(); return {}; }
        if (name === 'whistle') { if (soundOn) initAudio(); whistle(); return {}; }
        if (name === 'speed') { speedIdx = (speedIdx + 1) % SPEEDS.length; changed(); return { label: 'Speed: ' + SPEEDS[speedIdx].name }; }
        if (name === 'auto') { auto = !auto; if (auto && !moving) wait = 1.5; return { label: 'Auto Run: ' + (auto ? 'ON' : 'OFF'), pressed: auto }; }
        if (name === 'sound') { soundOn = !soundOn; if (soundOn) initAudio(); return { label: 'Sound: ' + (soundOn ? 'On' : 'Off'), pressed: soundOn }; }
        return {};
      },
      dropAt: go,                                       // a click on the train sends it off
      counts: counts,
      setOnChange: function (fn) { onChange = fn; },
      destroy: function () {
        this.stop();
        window.removeEventListener('keydown', onKeyDown);
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null; soundOn = false;
      }
    };
  }

  // ===========================================================================
  // The parts every widget below shares: canvas, loop, Space key and the API js/trophy-case.js uses.
  // `w` is the widget: update(dt), draw(ctx, crop, inLocker), poke() for a click, act(name), labels() for the
  // buttons whose text follows its state, counts(), quiet() to close its sound.
  // ===========================================================================
  function liveHost(canvas, opts, homeCrop, w) {
    opts = opts || {};
    var ctx, crop, inLocker = true, raf = 0, lastTs = 0, loopOn = false, keysOn = false, onChange = opts.onChange || null, shown = '';
    function attach(cv, cr, scale, transparent) {
      canvas = cv;
      crop = cr || homeCrop;
      inLocker = !!transparent;
      var s = scale || 0.5;
      canvas.width = Math.max(40, Math.round(crop.w * s));
      canvas.height = Math.max(24, Math.round(crop.h * s));
      ctx = canvas.getContext('2d');
      if (w.moved) w.moved(inLocker);
      render();
    }
    function render() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var sx = canvas.width / crop.w, sy = canvas.height / crop.h;
      ctx.setTransform(sx, 0, 0, sy, -crop.x * sx, -crop.y * sy);
      w.draw(ctx, crop, inLocker);
      if (!onChange) return;
      var c = w.counts(), now = JSON.stringify(c);
      if (now !== shown) { shown = now; onChange(c); }
    }
    function frame(ts) {
      if (!loopOn) return;
      var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;
      w.update(dt);
      render();
      raf = requestAnimationFrame(frame);
    }
    function onKeyDown(e) {
      if (!keysOn || e.code !== 'Space') return;
      e.preventDefault();
      w.poke();
    }
    window.addEventListener('keydown', onKeyDown);
    attach(canvas, opts.crop, opts.scale, opts.transparent);
    if (w.ready) w.ready(function () { if (!loopOn) render(); });
    return {
      start: function () { if (loopOn) return; loopOn = true; lastTs = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { loopOn = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      renderOnce: render, attach: attach,
      isRunning: function () { return loopOn; },
      enableKeys: function (on) { keysOn = !!on; },
      act: function (name) { var r = w.act(name) || {}; r.label = w.labels()[name]; if (!loopOn) render(); return r; },
      labels: w.labels,
      dropAt: function () { w.poke(); if (!loopOn) render(); },
      counts: w.counts,
      setOnChange: function (f) { onChange = f; shown = ''; },
      destroy: function () { this.stop(); window.removeEventListener('keydown', onKeyDown); w.quiet(); }
    };
  }

  // ===========================================================================
  // Pedal-powered sky car (Cody's locker)
  // Drawing code: docs/design-handoff/live/sky-car-source.html, unchanged except where marked. In the locker the rail hangs
  // under the top shelf and the car rides back and forth along it; the full view is the prototype's park.
  // ===========================================================================
  var SKYCAR_CROP = { x: 0, y: 0, w: 560, h: 280 };    // the wall under the shelf (ART_LIVE.cody)
  var SKYCAR_FULL = { x: 0, y: 0, w: 900, h: 500 };

  function createSkyCar(canvas, opts) {
    var ctx, W = SKYCAR_FULL.w, H = SKYCAR_FULL.h, home = true, carX = 170, PACES = [['Easy', 0.5], ['Cruise', 1], ['Sprint', 1.7]], pace = 1, STROLL = 0.45;
    var LEFT = 158, RIGHT = 402;                       // how far the car goes along the locker rail
    const C = {
      ink: '#1B1208',
      cream: '#F7F1E3',
      parchment: '#EAE6DC',
      steelLt: '#8A929A',
      steel: '#6B737B',
      steelDk: '#4B525A',
      gold: '#E8B238',
      goldDk: '#B8821B',
      red: '#C83E37',
      redDk: '#912520',
      blue: '#2E6BB0',
      blueDk: '#1E4A7D',
      green: '#3B7A52',
      greenDk: '#265336',
      woodLt: '#7A5E48',
      woodDk: '#574131',
      skin: '#F0BD92',
      skinDk: '#C99065',
      brown: '#78431F',
      orange: '#A86434'
    };
    const state = { playing: true, baseSpeed: STROLL, boost: 0, dir: 1, face: 1, soundOn: false, scrollX: 0, crankAngle: 0.6, wheelAngle: 0, swayAngle: 0, swayVel: 0, prevVel: STROLL, lastClickStep: 0 };
    let audioCtx = null;
    function playChainTick(intensity) {
      if (!state.soundOn) return;
      try {
        if (!audioCtx) {
          const AudioCtor = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtor) return;
          audioCtx = new AudioCtor();
        }
        if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(160 + intensity * 70, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.025);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.03);
      } catch (_) {}
    }
    const clouds = [
      { x: 0.12, y: 0.18, s: 1.05, spd: 0.12 },
      { x: 0.48, y: 0.11, s: 0.85, spd: 0.09 },
      { x: 0.82, y: 0.22, s: 1.2, spd: 0.14 },
      { x: 1.15, y: 0.14, s: 0.9, spd: 0.10 }
    ];
    function solveIK(hipX, hipY, footX, footY, L1, L2, bendDir) {
      const dx = footX - hipX;
      const dy = footY - hipY;
      const dist = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(L1 - L2) + 0.5), L1 + L2 - 0.5);
      const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
      const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      const xm = hipX + (a * dx) / dist;
      const ym = hipY + (a * dy) / dist;
      const rx = -(dy * h) / dist;
      const ry = (dx * h) / dist;
      return {
        x: xm + bendDir * rx,
        y: ym + bendDir * ry
      };
    }
    function roundRect(x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }
    function drawCloud(x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = C.cream;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-28, 6, 18, Math.PI * 0.5, Math.PI * 1.5);
      ctx.arc(-6, -8, 24, Math.PI, Math.PI * 1.9);
      ctx.arc(24, -2, 20, Math.PI * 1.15, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();
      // Cel underside shadow
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#DCE4EC';
      ctx.fillRect(-60, 14, 120, 20);
      ctx.restore();
      ctx.stroke();
      ctx.restore();
    }
    function drawFerrisWheel(x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);
      // Support A-frame
      ctx.strokeStyle = '#6E8EA8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 1.25);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.55, r * 1.25);
      ctx.stroke();

      // Rim & spokes
      ctx.strokeStyle = '#7C9CB5';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const a = angle + (i * Math.PI * 2) / 10;
        const gx = Math.cos(a) * r;
        const gy = Math.sin(a) * r;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(gx, gy);
        ctx.stroke();
        // Little gondola bucket
        ctx.fillStyle = i % 2 === 0 ? '#D48A7E' : '#E3C376';
        ctx.fillRect(gx - 5, gy, 10, 8);
      }
      ctx.restore();
    }
    function drawBackground(railY) {
      // Theme Park Sky (flat cel-banded retro sky)
      ctx.fillStyle = '#7FB6DC';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#9BC8E6';
      ctx.fillRect(0, H * 0.28, W, H * 0.3);
      ctx.fillStyle = '#CBE3F2';
      ctx.fillRect(0, H * 0.52, W, H * 0.48);

      // Warm sun upper-left
      ctx.save();
      ctx.fillStyle = C.cream;
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(W * 0.13, H * 0.2, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Parallax clouds
      const span = W + 240;
      clouds.forEach((cl) => {
        const cx = (((cl.x * W - state.scrollX * cl.spd) % span) + span) % span - 120;
        drawCloud(cx, H * cl.y, cl.s);
      });

      // Distant Ferris wheel scrolling slowly
      const parkSpan = Math.max(W + 320, 1100);
      const fwX = (((W * 0.74 - state.scrollX * 0.16) % parkSpan) + parkSpan) % parkSpan - 120;
      drawFerrisWheel(fwX, H * 0.73, Math.min(72, H * 0.16), state.scrollX * 0.0018);

      // Distant rolling hills (back layer)
      ctx.fillStyle = '#58946D';
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, H + 10);
      const hillStep = 260;
      const hOff1 = ((state.scrollX * 0.22) % hillStep + hillStep) % hillStep;
      for (let x = -hillStep; x <= W + hillStep; x += hillStep) {
        const sx = x - hOff1;
        ctx.quadraticCurveTo(sx + hillStep * 0.5, H * 0.72, sx + hillStep, H * 0.83);
      }
      ctx.lineTo(W + 10, H + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Foreground park treetops & bunting line
      ctx.fillStyle = C.green;
      ctx.beginPath();
      ctx.moveTo(-10, H + 10);
      const treeStep = 140;
      const hOff2 = ((state.scrollX * 0.42) % treeStep + treeStep) % treeStep;
      for (let x = -treeStep; x <= W + treeStep; x += treeStep) {
        const sx = x - hOff2;
        ctx.quadraticCurveTo(sx + treeStep * 0.5, H * 0.84, sx + treeStep, H * 0.91);
      }
      ctx.lineTo(W + 10, H + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    function drawSteelRail(railY) {
      const beamH = 26;
      const topY = railY - beamH / 2;

      // Strictly one clean horizontal steel rail bar (no extra vertical bars)

      // Main horizontal single steel I-beam bar
      // Center web
      ctx.fillStyle = C.steel;
      ctx.fillRect(0, topY + 5, W, beamH - 10);
      // Lower shadow inside web
      ctx.fillStyle = C.steelDk;
      ctx.fillRect(0, topY + beamH - 11, W, 6);

      // Top flange (upper-left lit)
      ctx.fillStyle = C.steelLt;
      ctx.fillRect(0, topY, W, 7);
      // Specular highlight strip on top flange
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, topY + 1.5, W, 2);

      // Bottom flange
      ctx.fillStyle = C.steelDk;
      ctx.fillRect(0, topY + beamH - 7, W, 7);

      // Thick espresso-black ink borders on the steel bar
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, topY); ctx.lineTo(W, topY);
      ctx.moveTo(0, topY + 7); ctx.lineTo(W, topY + 7);
      ctx.moveTo(0, topY + beamH - 7); ctx.lineTo(W, topY + beamH - 7);
      ctx.moveTo(0, topY + beamH); ctx.lineTo(W, topY + beamH);
      ctx.stroke();

      // Scrolling steel rivets along the single steel bar web
      const rivetStep = 64;
      const rOff = ((state.scrollX) % rivetStep + rivetStep) % rivetStep;
      for (let x = -rivetStep; x <= W + rivetStep; x += rivetStep) {
        const rx = x - rOff;
        ctx.fillStyle = C.steelLt;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, railY, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    function drawWheel(x, y, r, angle, isDrive) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      // Outer steel tire
      ctx.fillStyle = isDrive ? C.gold : C.steelLt;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner hub cavity
      ctx.fillStyle = C.steelDk;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Spokes
      ctx.strokeStyle = C.cream;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.6), Math.sin(a) * (r * 0.6));
        ctx.lineTo(-Math.cos(a) * (r * 0.6), -Math.sin(a) * (r * 0.6));
        ctx.stroke();
      }

      // Center bolt
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
    function drawAerialCar(cx, railY, scale) {
      ctx.save();
      ctx.translate(cx, railY);
      ctx.scale(scale * (Math.abs(state.face) < 0.08 ? 0.08 : state.face), scale);   // turns around instead of flipping

      // =========================================================
      // 1. OVERHEAD TROLLEY BOGIE (rides directly on the steel bar)
      // =========================================================
      const wheelY = -17;
      const frontWheelX = 40;
      const rearWheelX = -40;
      const wheelR = 14;

      // Trolley carriage plate behind wheels
      ctx.fillStyle = C.steelDk;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      roundRect(-56, -24, 112, 42, 10);
      ctx.fill();
      ctx.stroke();

      // Two rolling steel trolley wheels riding on top of the single steel bar
      drawWheel(rearWheelX, wheelY, wheelR, state.wheelAngle, true);
      drawWheel(frontWheelX, wheelY, wheelR, state.wheelAngle, false);

      // Lower guide rollers hugging underside of the steel bar
      drawWheel(-30, 17, 6.5, -state.wheelAngle * 1.8, false);
      drawWheel(30, 17, 6.5, -state.wheelAngle * 1.8, false);

      // Front trolley plate accent + pivot bolt
      ctx.fillStyle = C.steel;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      roundRect(-48, -6, 96, 20, 7);
      ctx.fill();
      ctx.stroke();
      // Specular pill on bogie
      ctx.fillStyle = C.cream;
      roundRect(-38, -2, 24, 4, 2);
      ctx.fill();

      // Pivot pin at (0, 22) where the suspended car swings gently
      const pivotY = 22;
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, pivotY, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // =========================================================
      // 2. SUSPENDED CAR + SINGLE RIDER (sways gently from pivot!)
      // =========================================================
      ctx.save();
      ctx.translate(0, pivotY);
      ctx.rotate(state.swayAngle);

      // Pedal crank position (open & clearly visible in front of rider)
      const crankX = 48;
      const crankY = 148;
      const crankR = 23;

      // Suspension steel gooseneck hanger arm routed cleanly BEHIND the rider's back
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 19;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-48, 22, -52, 82);
      ctx.lineTo(-48, 152);
      ctx.stroke();

      ctx.strokeStyle = C.steel;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-48, 22, -52, 82);
      ctx.lineTo(-48, 152);
      ctx.stroke();

      // Upper-left cel highlight on gooseneck hanger
      ctx.strokeStyle = C.steelLt;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.quadraticCurveTo(-51, 24, -55, 82);
      ctx.lineTo(-51, 142);
      ctx.stroke();

      // Animated gold drive chain running cleanly along the rear hanger mast (zero face overlap!)
      ctx.save();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.lineTo(-42, 146);
      ctx.stroke();
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -state.crankAngle * 18;
      ctx.beginPath();
      ctx.moveTo(-8, 6);
      ctx.lineTo(-42, 146);
      ctx.stroke();
      ctx.restore();

      // =========================================================
      // 3. BACK HALF OF AERIAL CAR + FAR LEG (behind rider)
      // =========================================================
      const hipX = -14;
      const hipY = 128;
      const thighL = 38;
      const shinL = 37;

      // Far pedal (180 degrees opposite)
      const farAngle = state.crankAngle + Math.PI;
      const farFootX = crankX + Math.cos(farAngle) * crankR;
      const farFootY = crankY + Math.sin(farAngle) * crankR;
      const farKnee = solveIK(hipX + 4, hipY, farFootX, farFootY, thighL, shinL, -1);

      // Draw far crank arm & pedal
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(crankX, crankY);
      ctx.lineTo(farFootX, farFootY);
      ctx.stroke();
      ctx.strokeStyle = C.steelDk;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Draw far leg (darker shade for depth)
      drawRiderLeg(hipX + 4, hipY, farKnee.x, farKnee.y, farFootX, farFootY, true);

      // Seat backrest behind rider
      ctx.fillStyle = C.woodDk;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      roundRect(-42, 86, 18, 54, 8);
      ctx.fill();
      ctx.stroke();

      // =========================================================
      // 4. SINGLE RIDER (retro cartoon character happily pedaling!)
      // =========================================================
      const effortBob = Math.sin(state.crankAngle * 2) * 2.4;
      const leanFwd = 0.06 + state.boost * 0.07;

      ctx.save();
      ctx.translate(hipX, hipY + effortBob);
      ctx.rotate(leanFwd);

      // Far arm reaching forward to handlebar
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, -34);
      ctx.lineTo(28, -22);
      ctx.lineTo(48, -20);
      ctx.stroke();
      ctx.strokeStyle = C.blueDk;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Rider Torso (royal blue retro jersey with cream stripe)
      ctx.fillStyle = C.blue;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-14, 4);
      ctx.quadraticCurveTo(-18, -26, -6, -46);
      ctx.lineTo(14, -46);
      ctx.quadraticCurveTo(22, -22, 16, 4);
      ctx.closePath();
      ctx.fill();
      // Torso shadow right/bottom
      ctx.save();
      ctx.clip();
      ctx.fillStyle = C.blueDk;
      ctx.fillRect(4, -48, 22, 56);
      // Gold varsity stripe across chest
      ctx.fillStyle = C.gold;
      ctx.fillRect(-20, -24, 45, 9);
      ctx.restore();
      ctx.stroke();

      // Neck
      ctx.fillStyle = C.skin;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      roundRect(-3, -55, 12, 13, 4);
      ctx.fill();
      ctx.stroke();

      // Head (cheerful smiling retro-cartoon rider facing forward!)
      ctx.save();
      ctx.translate(4, -67);
      ctx.rotate(Math.sin(state.crankAngle * 2 - 0.5) * 0.05);

      // Face circle
      ctx.fillStyle = C.skin;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cute nose
      ctx.fillStyle = C.skin;
      ctx.beginPath();
      ctx.arc(16, 1, 4.2, -Math.PI * 0.6, Math.PI * 0.6);
      ctx.fill();
      ctx.stroke();

      // Happy eye
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(7, -3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Rosy cheek
      ctx.fillStyle = 'rgba(200, 62, 55, 0.35)';
      ctx.beginPath();
      ctx.arc(8, 4, 3.8, 0, Math.PI * 2);
      ctx.fill();
      // Big cheerful smile
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(6, 4, 6.5, 0.15, Math.PI * 0.62);
      ctx.stroke();

      // Baseball cap (gold & crimson Trophy Room colors, brim facing forward!)
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-1, -4, 17.5, Math.PI * 1.05, Math.PI * 1.98);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cap brim
      ctx.fillStyle = C.red;
      ctx.beginPath();
      ctx.moveTo(4, -8);
      ctx.quadraticCurveTo(22, -11, 25, -4);
      ctx.quadraticCurveTo(16, -2, 2, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cream highlight pill on cap
      ctx.fillStyle = C.cream;
      roundRect(-10, -16, 10, 4, 2);
      ctx.fill();

      ctx.restore(); // end head

      // Near arm gripping the front handlebar
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(22, -16);
      ctx.lineTo(44, -20);
      ctx.stroke();
      ctx.strokeStyle = C.blue;
      ctx.lineWidth = 8;
      ctx.stroke();
      // Hand on grip
      ctx.fillStyle = C.skin;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(46, -20, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore(); // end torso

      // =========================================================
      // 5. NEAR LEG + FRONT PEDAL CRANKSET
      // =========================================================
      const nearFootX = crankX + Math.cos(state.crankAngle) * crankR;
      const nearFootY = crankY + Math.sin(state.crankAngle) * crankR;
      const nearKnee = solveIK(hipX, hipY + effortBob, nearFootX, nearFootY, thighL, shinL, -1);

      // Draw near leg
      drawRiderLeg(hipX, hipY + effortBob, nearKnee.x, nearKnee.y, nearFootX, nearFootY, false);

      // Chainring sprocket
      ctx.save();
      ctx.translate(crankX, crankY);
      ctx.rotate(state.crankAngle);
      ctx.fillStyle = C.steelLt;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sprocket cutouts
      ctx.fillStyle = C.steelDk;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Near crank arm & flat pedal bar
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(crankX, crankY);
      ctx.lineTo(nearFootX, nearFootY);
      ctx.stroke();
      ctx.strokeStyle = C.cream;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Pedal block
      ctx.fillStyle = C.ink;
      roundRect(nearFootX - 9, nearFootY - 3, 18, 6, 2);
      ctx.fill();

      // Center crank bolt
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(crankX, crankY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // =========================================================
      // 6. FRONT SHELL OF SUSPENDED AERIAL CAR CAB (1-SEATER)
      // =========================================================
      // Handlebar stem & grip
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(32, 134);
      ctx.lineTo(34, 104);
      ctx.stroke();
      ctx.strokeStyle = C.steelLt;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Sleek open-side retro theme-park Sky Cycle chassis (low swooping side rail so pedaling legs & crank are fully visible!)
      ctx.fillStyle = C.red;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-54, 122);
      ctx.lineTo(-20, 122);
      ctx.quadraticCurveTo(-4, 156, 22, 162);
      ctx.lineTo(54, 162);
      ctx.quadraticCurveTo(68, 154, 72, 126);
      ctx.quadraticCurveTo(96, 128, 98, 154);
      ctx.quadraticCurveTo(98, 182, 62, 184);
      ctx.lineTo(-36, 184);
      ctx.quadraticCurveTo(-60, 182, -58, 148);
      ctx.closePath();
      ctx.fill();

      // Cel shading & gold racing stripe clipped to car chassis
      ctx.save();
      ctx.clip();
      ctx.fillStyle = C.redDk;
      ctx.fillRect(-64, 169, 170, 22);
      ctx.fillStyle = C.gold;
      ctx.fillRect(-64, 158, 170, 8);
      ctx.fillStyle = C.ink;
      ctx.fillRect(-64, 157, 170, 2);
      ctx.fillRect(-64, 166, 170, 2);
      ctx.fillStyle = C.cream;
      roundRect(74, 132, 14, 4.5, 2);
      ctx.fill();
      roundRect(-48, 128, 18, 4.5, 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Front classic round headlamp
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(96, 148, 5.5, 9, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.cream;
      ctx.beginPath();
      ctx.arc(95, 145, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Car number roundel ("01") on rear fender
      ctx.fillStyle = C.cream;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(-32, 152, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.ink;
      ctx.font = '900 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(-32, 153); ctx.scale(state.face < 0 ? -1 : 1, 1);   // the number stays readable both ways
      ctx.fillText('01', 0, 0);
      ctx.scale(state.face < 0 ? -1 : 1, 1); ctx.translate(32, -153);

      // Subtle speed breeze lines when boosting!
      if (state.boost > 0.15) {
        ctx.save();
        ctx.strokeStyle = C.cream;
        ctx.globalAlpha = Math.min(0.85, state.boost * 0.7);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-76, 85); ctx.lineTo(-112 - state.boost * 24, 85);
        ctx.moveTo(-72, 138); ctx.lineTo(-124 - state.boost * 32, 138);
        ctx.moveTo(-66, 166); ctx.lineTo(-98 - state.boost * 18, 166);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore(); // end sway
      ctx.restore(); // end car transform
    }
    function drawRiderLeg(hx, hy, kx, ky, fx, fy, isFar) {
      // Thigh + Shin in denim pants
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy - 4);
      ctx.stroke();

      ctx.strokeStyle = isFar ? '#2B3A4D' : '#3E5875';
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy - 4);
      ctx.stroke();

      // Sneaker on pedal
      ctx.save();
      ctx.translate(fx, fy - 2);
      ctx.fillStyle = isFar ? C.redDk : C.red;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.lineTo(6, -5);
      ctx.quadraticCurveTo(16, -4, 16, 3);
      ctx.lineTo(-9, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cream sneaker sole
      ctx.fillStyle = C.cream;
      ctx.fillRect(-8, 1, 22, 2.5);
      ctx.restore();
    }

    // the locker's own rail: the prototype's, cut to length, on two hangers from the shelf
    function drawLockerRail(railY) {
      [[14, 14], [532, 14]].forEach(function (h) {
        ctx.fillStyle = C.steelDk; ctx.strokeStyle = C.ink; ctx.lineWidth = 3.5;
        ctx.fillRect(h[0], -4, h[1], railY - 6); ctx.strokeRect(h[0], -4, h[1], railY - 6);
      });
      ctx.save();
      ctx.translate(6, 0);
      ctx.beginPath(); ctx.rect(0, 0, 548, 280); ctx.clip();
      W = 548; drawSteelRail(railY); W = SKYCAR_FULL.w;
      ctx.restore();
      ctx.lineWidth = 3.5; ctx.strokeStyle = C.ink; ctx.strokeRect(6, railY - 13, 548, 26);
    }
    function turn() { state.dir *= -1; state.swayVel -= state.dir * 0.7; }
    function update(dt) {
      if (!state.playing) return;
      state.face += Math.max(-dt * 3.4, Math.min(dt * 3.4, state.dir - state.face));
    // Smoothly decay pedal boost
    state.boost = Math.max(0, state.boost - dt * 1.15);
    const effSpeed = state.baseSpeed + state.boost * 1.45;
    // Forward scroll speed (px/sec)
    const pxPerSec = effSpeed * 145 * Math.abs(state.face);
    state.scrollX += pxPerSec * dt * state.dir;
    // Exact mechanical coupling: crank rotation -> overhead wheel rotation
    const radPerSec = effSpeed * 6.8;
    state.crankAngle += radPerSec * dt;
    state.wheelAngle += (pxPerSec / 14) * dt;
    // Play subtle chain tick every quarter crank turn
    const stepIdx = Math.floor(state.crankAngle / (Math.PI * 0.5));
    if (stepIdx !== state.lastClickStep && effSpeed > 0.08) {
      state.lastClickStep = stepIdx;
      playChainTick(effSpeed);
    }
    // Spring-damper pendulum sway reacting to acceleration + pedaling rhythm
    const accel = (effSpeed - state.prevVel) / Math.max(dt, 0.008);
    state.prevVel = effSpeed;
    const pedalTorque = Math.sin(state.crankAngle * 2) * 0.032 * Math.min(effSpeed, 1.8);
    const targetAngle = Math.max(-0.16, Math.min(0.16, -accel * 0.012 + pedalTorque));
    const stiffness = 28;
    const damping = 4.6;
    state.swayVel += ((targetAngle - state.swayAngle) * stiffness - state.swayVel * damping) * dt;
    state.swayAngle += state.swayVel * dt;

      if (!home) return;
      carX += pxPerSec * dt * state.dir;
      if (carX > RIGHT && state.dir === 1) turn();
      if (carX < LEFT && state.dir === -1) turn();
      carX = Math.max(LEFT - 6, Math.min(RIGHT + 6, carX));
    }
    function draw(c) {
      ctx = c;
      if (home) { drawLockerRail(42); drawAerialCar(carX, 42, 1); return; }
      drawBackground(125); drawSteelRail(125); drawAerialCar(W * 0.5, 125, 1.55);
    }
    function boost() { state.playing = true; state.boost = Math.min(1.35, state.boost + 0.65); }
    function quiet() {
      state.soundOn = false;
      if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
      audioCtx = null;
    }
    return liveHost(canvas, opts, SKYCAR_CROP, {
      update: update, draw: draw, poke: boost, quiet: quiet,
      moved: function (inLocker) { home = inLocker; state.playing = state.playing || home; state.baseSpeed = home ? STROLL : PACES[pace][1]; },
      labels: function () { return { pace: 'Pace: ' + PACES[pace][0], pause: state.playing ? 'Pause' : 'Play', sound: 'Sound: ' + (state.soundOn ? 'On' : 'Off') }; },
      counts: function () { return { on: state.playing, mph: state.playing ? Math.round((state.baseSpeed + state.boost * 1.45) * 8.4) : 0 }; },
      act: function (name) {
        if (name === 'boost') { boost(); return {}; }
        if (name === 'turn') { turn(); return {}; }
        if (name === 'pace') { pace = (pace + 1) % PACES.length; state.baseSpeed = PACES[pace][1]; return {}; }
        if (name === 'pause') { state.playing = !state.playing; return { pressed: !state.playing }; }
        if (name === 'sound') { state.soundOn = !state.soundOn; if (state.soundOn) playChainTick(1); return { pressed: state.soundOn }; }
      }
    });
  }

  // ===========================================================================
  // Fairground Rotor ride (Josh Hudson's locker)
  // Drawing code: docs/design-handoff/live/rotor-source.html, unchanged except where marked. The drum spins up, the floor
  // drops away and the riders stay stuck to the wall.
  // ===========================================================================
  var ROTOR_CROP = { x: -152, y: -336, w: 304, h: 344 };   // the toy, its base on y = 0
  var ROTOR_FULL = { x: 0, y: 0, w: 900, h: 560 };

  function createRotor(canvas, opts) {
    var ctx, W = ROTOR_FULL.w, H = ROTOR_FULL.h, SPINS = [['Easy', 0.7], ['Fast', 1.5], ['Wild', 2.1]], spin = 1;
    const C = {
      ink: '#1B1208',
      cream: '#F7F1E3',
      parchment: '#EAE6DC',
      steelLt: '#8A929A',
      steel: '#6B737B',
      steelDk: '#4B525A',
      gold: '#E8B238',
      goldDk: '#B8821B',
      red: '#C83E37',
      redDk: '#912520',
      blue: '#2E6BB0',
      blueDk: '#1E4A7D',
      green: '#3B7A52',
      greenDk: '#265336',
      purple: '#6E468F',
      woodLt: '#7A5E48',
      woodDk: '#574131',
      orange: '#A86434',
      skin: '#F0BD92',
      skin2: '#D89A6C',
      skin3: '#A96D46'
    };
    const riders = [
      { offset: 0.0,            shirt: C.blue,   pants: '#2B3A4D', hair: '#4A2B16', hat: C.gold,  skin: C.skin,  wigglePhase: 0.2 },
      { offset: Math.PI * 0.5,  shirt: C.green,  pants: '#3A322C', hair: '#1B1208', hat: C.red,   skin: C.skin2, wigglePhase: 1.7 },
      { offset: Math.PI,        shirt: C.gold,   pants: C.blueDk,  hair: '#8C3B2B', hat: null,    skin: C.skin,  wigglePhase: 3.1 },
      { offset: Math.PI * 1.5,  shirt: C.purple, pants: '#2F3640', hair: '#1B1208', hat: C.cream, skin: C.skin3, wigglePhase: 4.5 }
    ];
    const state = { playing: true, autoCycle: true, cycleTime: 1.6, manualSpeed: 1.5, manualFloorTarget: 0, spinSpeed: 0.9, drumAngle: 0, floorDrop: 0, riderSlide: 0, bulbPhase: 0, bgMode: 'shelf', soundOn: false, wasDropped: false };
    let audioCtx = null;
    function playClunk(isDrop) {
      if (!state.soundOn) return;
      try {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          audioCtx = new AC();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(isDrop ? 130 : 95, now);
        osc.frequency.exponentialRampToValueAtTime(isDrop ? 42 : 165, now + 0.14);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      } catch (_) {}
    }
    function roundRect(x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }
    function drawBackground(shelfY) {
      if (state.bgMode === 'shelf') {
        // Cozy Trophy Room wood paneled wall + shelf lip
        ctx.fillStyle = '#4B3729';
        ctx.fillRect(0, 0, W, H);
        const plankW = 110;
        for (let x = 0; x < W; x += plankW) {
          ctx.fillStyle = (Math.floor(x / plankW) % 2 === 0) ? '#553F30' : '#4E392B';
          ctx.fillRect(x, 0, plankW, shelfY);
          ctx.fillStyle = '#38281D';
          ctx.fillRect(x + plankW - 3, 0, 3, shelfY);
        }
        // Subtle warm wall vignette highlight behind toy
        ctx.fillStyle = 'rgba(232, 178, 56, 0.08)';
        ctx.beginPath();
        ctx.arc(W * 0.5, shelfY - 140, 210, 0, Math.PI * 2);
        ctx.fill();

        // Trophy shelf surface
        ctx.fillStyle = C.woodLt;
        ctx.fillRect(0, shelfY, W, 24);
        ctx.fillStyle = C.woodDk;
        ctx.fillRect(0, shelfY + 24, W, H - shelfY);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, shelfY); ctx.lineTo(W, shelfY);
        ctx.moveTo(0, shelfY + 24); ctx.lineTo(W, shelfY + 24);
        ctx.stroke();
        return;
      }

      // Fairground twilight sky + carnival bunting + tabletop
      ctx.fillStyle = '#2B4C73';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#3B6491';
      ctx.fillRect(0, H * 0.28, W, H * 0.32);
      ctx.fillStyle = '#5882AD';
      ctx.fillRect(0, H * 0.54, W, H * 0.46);

      // Subtle twinkling fairground stars
      ctx.fillStyle = C.cream;
      const stars = [[0.12, 0.14], [0.24, 0.08], [0.76, 0.11], [0.88, 0.19], [0.64, 0.06], [0.35, 0.17]];
      stars.forEach(([sx, sy], idx) => {
        const r = 2 + Math.sin(state.bulbPhase * 2 + idx) * 0.8;
        ctx.beginPath();
        ctx.arc(W * sx, H * sy, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Overhead fairground bunting flags
      const flagColors = [C.red, C.gold, C.cream, C.blue];
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.quadraticCurveTo(W * 0.5, 58, W, 22);
      ctx.stroke();
      const numFlags = 14;
      for (let i = 0; i < numFlags; i++) {
        const t1 = i / numFlags;
        const t2 = (i + 0.85) / numFlags;
        const x1 = W * t1, x2 = W * t2;
        const y1 = 22 + 4 * t1 * (1 - t1) * 36;
        const y2 = 22 + 4 * t2 * (1 - t2) * 36;
        const xm = (x1 + x2) * 0.5;
        const ym = (y1 + y2) * 0.5 + 22;
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(xm, ym);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Fairground booth counter
      ctx.fillStyle = '#6E4B35';
      ctx.fillRect(0, shelfY, W, H - shelfY);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, shelfY); ctx.lineTo(W, shelfY);
      ctx.stroke();
    }
    function drawRider(rx, ry, facingScaleX, rider, pinnedAmt, spinSpeed) {
      ctx.save();
      ctx.translate(rx, ry);
      // Slight foreshortening as they wrap around cylinder curve
      const sx = Math.max(0.32, Math.abs(facingScaleX));
      ctx.scale(sx, 1);

      const gWiggle = Math.sin(state.bulbPhase * 9 + rider.wigglePhase) * 2.5 * pinnedAmt;
      const armSpread = 0.25 + pinnedAmt * 0.95; // arms fly out against wall when floor drops!
      const legSpread = 0.12 + pinnedAmt * 0.38;

      // Legs
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, 8); ctx.lineTo(-4 - legSpread * 14, 28 + gWiggle * 0.4);
      ctx.moveTo(4, 8);  ctx.lineTo(4 + legSpread * 14, 28 - gWiggle * 0.4);
      ctx.stroke();

      ctx.strokeStyle = rider.pants;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-4, 8); ctx.lineTo(-4 - legSpread * 14, 28 + gWiggle * 0.4);
      ctx.moveTo(4, 8);  ctx.lineTo(4 + legSpread * 14, 28 - gWiggle * 0.4);
      ctx.stroke();

      // Little shoes
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(-4 - legSpread * 14, 29 + gWiggle * 0.4, 3.8, 0, Math.PI * 2);
      ctx.arc(4 + legSpread * 14, 29 - gWiggle * 0.4, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Arms splayed against wall!
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(-7, -8); ctx.lineTo(-10 - armSpread * 13, -10 - pinnedAmt * 10 + gWiggle);
      ctx.moveTo(7, -8);  ctx.lineTo(10 + armSpread * 13, -10 - pinnedAmt * 10 - gWiggle);
      ctx.stroke();
      ctx.strokeStyle = rider.shirt;
      ctx.lineWidth = 3.8;
      ctx.stroke();

      // Torso
      ctx.fillStyle = rider.shirt;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.8;
      roundRect(-9, -12, 18, 22, 5);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.fillStyle = rider.skin;
      ctx.beginPath();
      ctx.arc(0, -21, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hair / Hat
      if (rider.hat) {
        ctx.fillStyle = rider.hat;
        ctx.beginPath();
        ctx.arc(0, -23, 9.8, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = rider.hair;
        ctx.beginPath();
        ctx.arc(0, -23, 9.5, Math.PI * 0.95, Math.PI * 2.05);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Wide thrilled cartoon eyes & open "WHOA!" grin when pinned!
      ctx.fillStyle = C.cream;
      ctx.beginPath();
      ctx.arc(-3.2, -21, pinnedAmt > 0.3 ? 2.5 : 1.9, 0, Math.PI * 2);
      ctx.arc(3.2, -21, pinnedAmt > 0.3 ? 2.5 : 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(-3.2, -21, 1.2, 0, Math.PI * 2);
      ctx.arc(3.2, -21, 1.2, 0, Math.PI * 2);
      ctx.fill();

      if (pinnedAmt > 0.3 || spinSpeed > 0.8) {
        // Thrilled open mouth!
        ctx.fillStyle = C.ink;
        ctx.beginPath();
        ctx.ellipse(0, -15.5, 3.2, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, -17, 3, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }

      ctx.restore();
    }
    function drawRotorToy(cx, baseY, scale) {
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(scale, scale);

      // Dimensions in toy local coordinates (base sits at y = 0)
      const drumR = 112;
      const drumBotY = -62;
      const drumTopY = -234;
      const drumH = drumBotY - drumTopY; // 172px tall
      const ellipseRY = 24;

      // =========================================================
      // 1. CHUNKY CARNIVAL TOY PEDESTAL BASE (sits flat on shelf)
      // =========================================================
      // Bottom rubberized dark rim
      ctx.fillStyle = C.steelDk;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      roundRect(-146, -16, 292, 16, 6);
      ctx.fill();
      ctx.stroke();

      // Main enamel toy base housing
      ctx.fillStyle = C.red;
      roundRect(-136, -64, 272, 50, 10);
      ctx.fill();
      ctx.save();
      ctx.clip();
      // Carnival gold stripe along base
      ctx.fillStyle = C.gold;
      ctx.fillRect(-140, -34, 280, 12);
      ctx.fillStyle = C.ink;
      ctx.fillRect(-140, -35, 280, 2.5);
      ctx.fillRect(-140, -22, 280, 2.5);
      // Right cel shadow
      ctx.fillStyle = 'rgba(27, 18, 8, 0.22)';
      ctx.fillRect(62, -68, 85, 60);
      // Cream highlight pill
      ctx.fillStyle = C.cream;
      roundRect(-124, -56, 36, 5, 2.5);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      roundRect(-136, -64, 272, 50, 10);
      ctx.stroke();



      // =========================================================
      // 2. SPINNING BARREL INTERIOR (CUTAWAY BACK WALL)
      // =========================================================
      // Clip to cylindrical interior
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-drumR, drumTopY);
      ctx.lineTo(-drumR, drumBotY);
      ctx.ellipse(0, drumBotY, drumR, ellipseRY, 0, Math.PI, 0, true);
      ctx.lineTo(drumR, drumTopY);
      ctx.ellipse(0, drumTopY, drumR, ellipseRY, 0, 0, Math.PI, true);
      ctx.closePath();
      ctx.clip();

      // Interior padded drum wall (12 vertical padded panels rotating smoothly in 3D!)
      const numPanels = 12;
      for (let i = 0; i < numPanels; i++) {
        const a0 = state.drumAngle + (i * Math.PI * 2) / numPanels;
        const a1 = state.drumAngle + ((i + 1) * Math.PI * 2) / numPanels;
        // Back wall spans angles where sin(a) <= 0 (facing viewer from inside)
        const midA = (a0 + a1) * 0.5;
        if (Math.sin(midA) > 0.15) continue;
        const x0 = Math.cos(a0) * drumR;
        const x1 = Math.cos(a1) * drumR;
        const leftX = Math.min(x0, x1);
        const rightX = Math.max(x0, x1);
        const isAlt = i % 2 === 0;
        // Cylindrical cel shading (darker near left/right edges)
        const edgeShade = Math.abs(Math.cos(midA));
        if (edgeShade > 0.72) {
          ctx.fillStyle = isAlt ? '#2B4E7A' : '#C5BFA8';
        } else {
          ctx.fillStyle = isAlt ? '#3B6DA6' : C.parchment;
        }
        ctx.fillRect(leftX - 0.5, drumTopY - ellipseRY, (rightX - leftX) + 1.2, drumH + ellipseRY * 2);
        // Vertical seam line
        ctx.strokeStyle = 'rgba(27, 18, 8, 0.38)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, drumTopY - ellipseRY);
        ctx.lineTo(x0, drumBotY + ellipseRY);
        ctx.stroke();
      }

      // Horizontal padded handrail band around inside wall
      ctx.fillStyle = 'rgba(27, 18, 8, 0.22)';
      ctx.fillRect(-drumR, drumTopY + 54, drumR * 2, 10);
      ctx.fillStyle = C.gold;
      ctx.fillRect(-drumR, drumTopY + 52, drumR * 2, 7);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-drumR, drumTopY + 52); ctx.lineTo(drumR, drumTopY + 52);
      ctx.moveTo(-drumR, drumTopY + 59); ctx.lineTo(drumR, drumTopY + 59);
      ctx.stroke();

      // =========================================================
      // 3. HYDRAULIC DROPPING FLOOR PLATFORM + PISTON
      // =========================================================
      const floorUpY = drumBotY - 46;
      const floorDownY = drumBotY + 2;
      const floorY = floorUpY + state.floorDrop * (floorDownY - floorUpY);

      // Dark recessed pit beneath floor
      ctx.fillStyle = '#251D17';
      ctx.fillRect(-drumR, floorY, drumR * 2, drumBotY - floorY + ellipseRY + 10);

      // Central hydraulic piston shaft under floor
      ctx.fillStyle = C.steelLt;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.fillRect(-12, floorY + 8, 24, 65);
      ctx.strokeRect(-12, floorY + 8, 24, 65);

      // Circular steel-and-wood floor disc
      ctx.fillStyle = C.woodLt;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, floorY, drumR - 4, ellipseRY * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating radial floor spokes so you see the floor spinning too!
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, floorY, drumR - 6, ellipseRY * 0.82, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = C.woodDk;
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const a = state.drumAngle + (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, floorY);
        ctx.lineTo(Math.cos(a) * drumR, floorY + Math.sin(a) * ellipseRY * 0.9);
        ctx.stroke();
      }
      ctx.restore();

      // Yellow hazard rim on floor edge
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, floorY, drumR - 6, ellipseRY * 0.82, 0, 0, Math.PI);
      ctx.stroke();

      // =========================================================
      // 4. TINY RIDERS STUCK TO THE SPINNING BACK WALL!
      // =========================================================
      // Compute each rider's 3D cylindrical position (only draw those on the visible back half!)
      const riderRadius = drumR - 14;
      const pinnedHeightY = floorUpY - 30; // height where they stay stuck when floor drops!
      const standingHeightY = floorY - 30;
      // When spinSpeed is high (> 0.65), riders stay pinned at pinnedHeightY even when floor drops!
      const gFactor = Math.min(1, Math.max(0, (state.spinSpeed - 0.45) / 0.5));
      const riderY = pinnedHeightY * gFactor + standingHeightY * (1 - gFactor);
      const pinnedAmt = gFactor * state.floorDrop;

      const visibleRiders = riders
        .map((r) => {
          const a = state.drumAngle + r.offset;
          const depth = Math.sin(a); // -1 = dead center back wall, +1 = front cutaway
          return { rider: r, a, depth, x: Math.cos(a) * riderRadius };
        })
        .filter((item) => item.depth < 0.25) // visible inside cutaway opening
        .sort((a, b) => a.depth - b.depth);

      visibleRiders.forEach(({ rider, a, depth, x }) => {
        // Slight elliptical curve offset along back wall
        const curveY = depth * (ellipseRY * 0.55);
        // Horizontal foreshortening based on angle around cylinder
        const facing = -Math.sin(a);
        drawRider(x, riderY + curveY, facing, rider, pinnedAmt, state.spinSpeed);
      });

      ctx.restore(); // end interior barrel clip

      // =========================================================
      // 5. EXTERIOR BARREL RIM & STRIPED SIDE WALLS (CUTAWAY FRAME)
      // =========================================================
      // Left & right narrow exterior carnival striped lips framing the cutaway
      const lipW = 22;
      [-1, 1].forEach((side) => {
        const lx = side === -1 ? -drumR : drumR - lipW;
        ctx.fillStyle = C.red;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.rect(lx, drumTopY, lipW, drumH);
        ctx.fill();
        // Cream vertical carnival stripe
        ctx.fillStyle = C.cream;
        ctx.fillRect(lx + (side === -1 ? 6 : 7), drumTopY + 2, 8, drumH - 4);
        ctx.strokeRect(lx, drumTopY, lipW, drumH);
      });

      // Bottom curved exterior barrel collar
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, drumBotY, drumR + 3, ellipseRY + 2, 0, 0, Math.PI);
      ctx.lineTo(-drumR - 3, drumBotY - 10);
      ctx.ellipse(0, drumBotY - 10, drumR + 3, ellipseRY + 2, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Front vintage toy control panel (drawn on top of base collar so gear & lever are 100% visible!)
      ctx.fillStyle = C.steel;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.2;
      roundRect(-42, -39, 84, 30, 6);
      ctx.fill();
      ctx.stroke();
      // Little spinning drive gear window inside base
      ctx.save();
      ctx.translate(-16, -24);
      ctx.rotate(state.drumAngle * 1.6);
      ctx.fillStyle = C.gold;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        const rad = i % 2 === 0 ? 9 : 6.2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.steelDk;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Mechanical lever (tilts right when floor is dropped!)
      const leverAngle = -0.45 + state.floorDrop * 0.9;
      ctx.save();
      ctx.translate(18, -18);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.sin(leverAngle) * 16, -Math.cos(leverAngle) * 16);
      ctx.stroke();
      ctx.fillStyle = state.floorDrop > 0.5 ? C.red : C.green;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(Math.sin(leverAngle) * 16, -Math.cos(leverAngle) * 16, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Top exterior barrel crown ring
      ctx.fillStyle = C.red;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, drumTopY, drumR + 4, ellipseRY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner dark top opening ellipse
      ctx.fillStyle = '#2A221C';
      ctx.beginPath();
      ctx.ellipse(0, drumTopY, drumR - 12, ellipseRY * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Spinning top crown cap bolts so top rim visibly rotates!
      for (let i = 0; i < 8; i++) {
        const a = state.drumAngle + (i * Math.PI * 2) / 8;
        if (Math.sin(a) < -0.1) continue;
        const bx = Math.cos(a) * (drumR - 4);
        const by = drumTopY + Math.sin(a) * (ellipseRY - 2);
        ctx.fillStyle = C.gold;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // =========================================================
      // 6. VINTAGE CARNIVAL "ROTOR" MARQUEE SIGN WITH CHASING BULBS
      // =========================================================
      // Two brass support posts holding marquee
      ctx.fillStyle = C.goldDk;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3.5;
      roundRect(-78, drumTopY - 56, 12, 48, 3);
      ctx.fill(); ctx.stroke();
      roundRect(66, drumTopY - 56, 12, 48, 3);
      ctx.fill(); ctx.stroke();

      // Marquee board
      const signY = drumTopY - 94;
      ctx.fillStyle = C.red;
      roundRect(-94, signY, 188, 48, 12);
      ctx.fill();
      ctx.stroke();

      // Inner cream marquee border
      ctx.fillStyle = C.cream;
      roundRect(-84, signY + 8, 168, 32, 7);
      ctx.fill();
      ctx.stroke();

      // Bold "ROTOR" carnival lettering
      ctx.fillStyle = C.red;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 4;
      ctx.font = '900 24px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('ROTOR', 0, signY + 25);
      ctx.fillText('ROTOR', 0, signY + 25);

      // Chasing warm carnival marquee bulbs around sign perimeter
      const bulbPositions = [
        [-86, signY + 4], [-58, signY + 4], [-29, signY + 4], [0, signY + 4], [29, signY + 4], [58, signY + 4], [86, signY + 4],
        [86, signY + 24], [86, signY + 44],
        [58, signY + 44], [29, signY + 44], [0, signY + 44], [-29, signY + 44], [-58, signY + 44], [-86, signY + 44],
        [-86, signY + 24]
      ];
      const litIdx = Math.floor(state.bulbPhase * 8) % 2;
      bulbPositions.forEach(([bx, by], idx) => {
        const isLit = (idx % 2) === litIdx;
        ctx.fillStyle = isLit ? C.gold : '#6B5230';
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (isLit) {
          ctx.fillStyle = C.cream;
          ctx.beginPath();
          ctx.arc(bx - 1, by - 1, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Subtle speed motion swooshes around exterior when spinning fast!
      if (state.spinSpeed > 1.05) {
        const alpha = Math.min(0.75, (state.spinSpeed - 1.0) * 0.8);
        ctx.save();
        ctx.strokeStyle = C.cream;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        const wob = Math.sin(state.bulbPhase * 12) * 8;
        ctx.beginPath();
        ctx.arc(0, drumTopY + 86 + wob, drumR + 18, -0.35, 0.25);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, drumTopY + 106 - wob, drumR + 22, Math.PI - 0.25, Math.PI + 0.35);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    function update(dt) {
      if (!state.playing) return;
      state.bulbPhase += dt;
      let targetSpeed = state.manualSpeed;
      let targetFloor = state.manualFloorTarget;
      if (state.autoCycle) {
        // 11-second full fairground Rotor ride cycle!
        state.cycleTime = (state.cycleTime + dt) % 11.0;
        const t = state.cycleTime;
        if (t < 2.4) {
          // Spin up with floor UP
          targetSpeed = 0.25 + (t / 2.4) * 1.35;
          targetFloor = 0;
        } else if (t < 7.6) {
          // Peak spin — FLOOR DROPS! Riders stuck to wall!
          targetSpeed = 1.65;
          targetFloor = 1;
        } else if (t < 9.5) {
          // Floor rises back up while slowing down
          targetSpeed = 1.65 - ((t - 7.6) / 1.9) * 1.4;
          targetFloor = 0;
        } else {
          // Gentle coast/boarding pause before next cycle
          targetSpeed = 0.22;
          targetFloor = 0;
        }
      }
      // Smooth acceleration & hydraulic floor motion
      state.spinSpeed += (targetSpeed - state.spinSpeed) * Math.min(1, dt * 3.2);
      state.floorDrop += (targetFloor - state.floorDrop) * Math.min(1, dt * 5.5);
      // Trigger mechanical clunk sound when crossing mid-drop
      const isNowDropped = targetFloor > 0.5;
      if (isNowDropped !== state.wasDropped) {
        state.wasDropped = isNowDropped;
        playClunk(isNowDropped);
      }
      state.drumAngle += state.spinSpeed * 5.2 * dt;
    }
    function draw(c, crop, inLocker) {
      ctx = c;
      if (inLocker) { drawRotorToy(0, 0, 1); return; }
      drawBackground(482); drawRotorToy(W * 0.5, 484, 1.36);
    }
    function dropFloor() {
      state.playing = true;
      state.autoCycle = false;
      state.manualFloorTarget = state.floorDrop > 0.5 ? 0 : 1;
    }
    function quiet() {
      state.soundOn = false;
      if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
      audioCtx = null;
    }
    return liveHost(canvas, opts, ROTOR_CROP, {
      update: update, draw: draw, poke: dropFloor, quiet: quiet,
      labels: function () { return { spin: 'Spin: ' + SPINS[spin][0], auto: 'Auto Ride: ' + (state.autoCycle ? 'ON' : 'OFF'), scene: 'Scene: ' + (state.bgMode === 'shelf' ? 'Shelf' : 'Fair'), pause: state.playing ? 'Pause' : 'Play', sound: 'Sound: ' + (state.soundOn ? 'On' : 'Off') }; },
      counts: function () { return { on: state.playing, auto: state.autoCycle, rpm: state.playing ? Math.round(state.spinSpeed * 22) : 0, dropped: state.floorDrop > 0.45 }; },
      act: function (name) {
        if (name === 'floor') { dropFloor(); return {}; }
        if (name === 'spin') { spin = (spin + 1) % SPINS.length; state.autoCycle = false; state.manualSpeed = SPINS[spin][1]; return {}; }
        if (name === 'auto') { state.autoCycle = !state.autoCycle; if (state.autoCycle) state.cycleTime = 0; return { pressed: state.autoCycle }; }
        if (name === 'scene') { state.bgMode = state.bgMode === 'shelf' ? 'fair' : 'shelf'; return {}; }
        if (name === 'pause') { state.playing = !state.playing; return { pressed: !state.playing }; }
        if (name === 'sound') { state.soundOn = !state.soundOn; if (state.soundOn) playClunk(true); return { pressed: state.soundOn }; }
      }
    });
  }

  // ===========================================================================
  // Spartan ledge kick (Ian's locker)
  // Drawing code: docs/design-handoff/live/spartan-kick-source.html, unchanged except where marked. In the locker the end of
  // the small shelf is the ledge; the full view is the prototype's cliff.
  // ===========================================================================
  var KICK_CROP = { x: -250, y: -190, w: 590, h: 455 };    // scene units, the ledge ends at x = 28, y = 0 (ART_LIVE.ian)
  var KICK_FULL = { x: 0, y: 0, w: 900, h: 520 };

  function createSpartanKick(canvas, opts) {
    var ctx, home = true, SPEEDS = [['Normal', 1], ['Fast', 1.6], ['Slow-Mo', 0.35]], speed = 0;
    const P = {
      ink: '#1B1208',
      cream: '#F7F1E3',
      parchment: '#EAE6DC',
      gold: '#E8B238',
      goldDk: '#B8821B',
      red: '#C83E37',
      redDk: '#8F2621',
      blue: '#2E6BB0',
      green: '#3B7A52',
      purple: '#6E468F',
      purpleDk: '#4B2E66',
      steelLt: '#8A929A',
      steel: '#6B737B',
      steelDk: '#4B525A',
      woodLt: '#7A5E48',
      wood: '#574131',
      leather: '#A86434',
      leatherDk: '#78431F',
      skin: '#DFA57A',
      skinDk: '#B5774D',
      envoySkin: '#C98E62',
      envoySkinDk: '#9C653D'
    };
    const CYCLE_DURATION = 5.1; // seconds per full loop
    const T_STANDOFF_END = 0.95;
    const T_WINDUP_END = 1.62;
    const T_IMPACT = 1.72;
    const T_HITSTOP_END = 1.90;
    const T_FALL_END = 3.85;
    const T_VICTORY_END = 4.55;
    const state = { playing: true, speed: 1, backdrop: 'cliff', soundOn: false, cycleTime: 0.2, worldTime: 0, kicks: 0, phase: 'STANDOFF', impactTriggeredThisCycle: false, splashTriggeredThisCycle: false, shakeTime: 0, shakeIntensity: 0, particles: [], scrollProp: null, sandalProp: null, echoRings: [] };
    let audioCtx = null;
    function ensureAudio() {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
    }
    function playKickSFX() {
      if (!state.soundOn) return;
      ensureAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;

      // 1. Heavy impact bass thud
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.28);

      // 2. Crisp slap noise burst
      const bufLen = Math.floor(audioCtx.sampleRate * 0.12);
      const buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 2.2);
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const nGain = audioCtx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(audioCtx.destination);
      noise.start(now);

      // 3. Comic falling slide whistle
      const wOsc = audioCtx.createOscillator();
      const wGain = audioCtx.createGain();
      wOsc.type = 'sine';
      wOsc.frequency.setValueAtTime(760, now + 0.16);
      wOsc.frequency.exponentialRampToValueAtTime(185, now + 1.35);
      wGain.gain.setValueAtTime(0.001, now + 0.15);
      wGain.gain.linearRampToValueAtTime(0.11, now + 0.24);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 1.40);
      wOsc.connect(wGain);
      wGain.connect(audioCtx.destination);
      wOsc.start(now + 0.15);
      wOsc.stop(now + 1.42);
    }
    function playDistantPoofSFX() {
      if (!state.soundOn) return;
      ensureAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    }
    function clamp(v, min, max) {
      return v < min ? min : (v > max ? max : v);
    }
    function lerp(a, b, t) {
      return a + (b - a) * t;
    }
    function easeOutCubic(t) {
      t = clamp(t, 0, 1);
      return 1 - Math.pow(1 - t, 3);
    }
    function easeInOutQuad(t) {
      t = clamp(t, 0, 1);
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    }
    function easeOutBack(t) {
      t = clamp(t, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    function spawnImpactBurst(x, y) {
      // Dust puffs and stone pebbles
      for (let i = 0; i < 16; i++) {
        const ang = -Math.PI * 0.45 + (Math.random() - 0.5) * 1.4;
        const spd = 90 + Math.random() * 240;
        const isPebble = i < 7;
        state.particles.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 24,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isPebble ? 40 : 15),
          r: isPebble ? (3 + Math.random() * 4.5) : (8 + Math.random() * 11),
          life: 0,
          maxLife: isPebble ? (0.7 + Math.random() * 0.5) : (0.45 + Math.random() * 0.35),
          kind: isPebble ? 'pebble' : 'dust',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10
        });
      }

      // Flying parchment scroll
      state.scrollProp = {
        x: x + 20,
        y: y - 34,
        vx: 115,
        vy: -175,
        rot: -0.3,
        vrot: 6.5,
        life: 0,
        maxLife: 2.3
      };

      // Flying sandal
      state.sandalProp = {
        x: x + 10,
        y: y + 48,
        vx: 165,
        vy: -225,
        rot: 0.2,
        vrot: -9.5,
        life: 0,
        maxLife: 2.3
      };
    }
    function spawnFootDust(x, y) {
      for (let i = 0; i < 6; i++) {
        state.particles.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y,
          vx: -25 - Math.random() * 55,
          vy: -15 - Math.random() * 35,
          r: 6 + Math.random() * 7,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.2,
          kind: 'dust',
          rot: 0,
          vrot: 0
        });
      }
    }
    function spawnAbyssPoof(x, y) {
      state.echoRings.push({ x: x, y: y, life: 0, maxLife: 0.85 });
      for (let i = 0; i < 9; i++) {
        const ang = (Math.PI * 2 * i) / 9 + Math.random() * 0.3;
        const spd = 25 + Math.random() * 45;
        state.particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          r: 7 + Math.random() * 8,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.25,
          kind: 'poof',
          rot: 0,
          vrot: 0
        });
      }
    }
    function updateParticles(dt) {
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          state.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'pebble') {
          pt.vy += 520 * dt;
          pt.rot += pt.vrot * dt;
        } else {
          pt.vx *= Math.pow(0.25, dt);
          pt.vy *= Math.pow(0.4, dt);
        }
      }

      if (state.scrollProp) {
        const s = state.scrollProp;
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 290 * dt;
        s.vx *= Math.pow(0.75, dt);
        s.rot += s.vrot * dt;
        if (s.life >= s.maxLife) state.scrollProp = null;
      }

      if (state.sandalProp) {
        const s = state.sandalProp;
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 430 * dt;
        s.rot += s.vrot * dt;
        if (s.life >= s.maxLife) state.sandalProp = null;
      }

      for (let i = state.echoRings.length - 1; i >= 0; i--) {
        const r = state.echoRings[i];
        r.life += dt;
        if (r.life >= r.maxLife) state.echoRings.splice(i, 1);
      }
    }
    function inkStroke(lineW) {
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = lineW;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    function drawRoundedRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    function drawSpecPill(x, y, rx, ry, rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot || 0);
      ctx.fillStyle = P.cream;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    function drawBackdrop(W, H, t) {
      if (state.backdrop === 'transparent') {
        const sq = 22;
        for (let y = 0; y < H; y += sq) {
          for (let x = 0; x < W; x += sq) {
            ctx.fillStyle = ((Math.floor(x / sq) + Math.floor(y / sq)) % 2 === 0) ? '#26201B' : '#1E1915';
            ctx.fillRect(x, y, sq, sq);
          }
        }
        return;
      }

      if (state.backdrop === 'trophy') {
        // Warm Greenville Natives Trophy Room wood paneling
        ctx.fillStyle = '#4B3628';
        ctx.fillRect(0, 0, W, H);
        const plankW = 92;
        for (let x = 0; x < W; x += plankW) {
          ctx.fillStyle = (Math.floor(x / plankW) % 2 === 0) ? '#574131' : '#513C2D';
          ctx.fillRect(x, 0, plankW - 2, H);
          ctx.fillStyle = '#3A291E';
          ctx.fillRect(x + plankW - 2, 0, 2, H);
        }
        // Subtle wainscoting rail
        ctx.fillStyle = '#6B513D';
        ctx.fillRect(0, H * 0.72, W, 10);
        ctx.fillStyle = P.ink;
        ctx.fillRect(0, H * 0.72, W, 2.5);
        ctx.fillRect(0, H * 0.72 + 10, W, 2.5);
        return;
      }

      // Default: Dramatic Cel-Shaded Sunset Cliff Sky
      // Stepped flat color bands (no soft gradients, cel-illustration feel)
      ctx.fillStyle = '#C96A3B';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#D98646';
      ctx.fillRect(0, H * 0.24, W, H * 0.24);
      ctx.fillStyle = '#E8A855';
      ctx.fillRect(0, H * 0.44, W, H * 0.24);
      ctx.fillStyle = '#F2C97D';
      ctx.fillRect(0, H * 0.62, W, H * 0.38);

      // Big graphic low sun
      const sunX = W * 0.76;
      const sunY = H * 0.36;
      const sunR = Math.min(W, H) * 0.14;
      ctx.fillStyle = '#F7E3A8';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 1.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.cream;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Stylized cel-shaded clouds drifting slowly
      const drift = (t * 9) % (W + 260);
      drawCloud(W - drift + 120, H * 0.17, 1.05);
      drawCloud(((W * 0.45 - t * 6) % (W + 240) + W + 240) % (W + 240) - 120, H * 0.27, 0.8);

      // Far mountain silhouette + tiny Doric temple on distant ridge
      ctx.fillStyle = '#8F563A';
      ctx.beginPath();
      ctx.moveTo(0, H * 0.76);
      ctx.lineTo(W * 0.18, H * 0.60);
      ctx.lineTo(W * 0.38, H * 0.68);
      ctx.lineTo(W * 0.62, H * 0.54);
      ctx.lineTo(W * 0.82, H * 0.58);
      ctx.lineTo(W, H * 0.49);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      // Distant Greek temple silhouette on right ridge
      const tx = W * 0.79;
      const ty = H * 0.545;
      ctx.fillStyle = '#74422C';
      ctx.fillRect(tx - 34, ty, 68, 7);
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(tx - 28 + i * 13, ty - 22, 5, 22);
      }
      ctx.beginPath();
      ctx.moveTo(tx - 38, ty - 22);
      ctx.lineTo(tx, ty - 36);
      ctx.lineTo(tx + 38, ty - 22);
      ctx.closePath();
      ctx.fill();

      // Deep chasm mist band on the right half
      ctx.fillStyle = '#5E3829';
      ctx.beginPath();
      ctx.moveTo(W * 0.44, H);
      ctx.lineTo(W * 0.50, H * 0.78);
      ctx.lineTo(W * 0.76, H * 0.82);
      ctx.lineTo(W, H * 0.74);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // Layered chasm mist puffs drifting along the pit floor
      ctx.fillStyle = 'rgba(247, 241, 227, 0.14)';
      ctx.beginPath();
      ctx.moveTo(W * 0.44, H);
      for (let i = 0; i <= 10; i++) {
        const mx = W * 0.46 + i * (W * 0.06);
        const my = H * 0.91 + Math.sin(t * 0.8 + i * 1.1) * 8;
        ctx.arc(mx, my, 36 + (i % 3) * 10, Math.PI, 0, false);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
    function drawCloud(x, y, sc) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.fillStyle = '#F7D89C';
      ctx.beginPath();
      ctx.arc(-28, 4, 18, 0, Math.PI * 2);
      ctx.arc(-4, -4, 24, 0, Math.PI * 2);
      ctx.arc(24, 2, 19, 0, Math.PI * 2);
      ctx.arc(42, 8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8B26B';
      ctx.fillRect(-44, 10, 96, 10);
      ctx.restore();
    }
    function drawCliffLedge(ledgeX, ledgeY, sceneLeft, sceneBottom) {
      ctx.save();

      // Main cliff body (left side up to ledgeX, dropping sharply into abyss)
      ctx.beginPath();
      ctx.moveTo(sceneLeft - 60, ledgeY);
      ctx.lineTo(ledgeX - 8, ledgeY);
      ctx.lineTo(ledgeX + 6, ledgeY + 12);
      ctx.lineTo(ledgeX - 4, ledgeY + 38);
      ctx.lineTo(ledgeX - 24, ledgeY + 95);
      ctx.lineTo(ledgeX - 16, ledgeY + 170);
      ctx.lineTo(ledgeX - 48, sceneBottom + 80);
      ctx.lineTo(sceneLeft - 60, sceneBottom + 80);
      ctx.closePath();
      ctx.fillStyle = P.steel;
      ctx.fill();

      // Right shadow facet of cliff face
      ctx.beginPath();
      ctx.moveTo(ledgeX - 8, ledgeY);
      ctx.lineTo(ledgeX + 6, ledgeY + 12);
      ctx.lineTo(ledgeX - 4, ledgeY + 38);
      ctx.lineTo(ledgeX - 24, ledgeY + 95);
      ctx.lineTo(ledgeX - 16, ledgeY + 170);
      ctx.lineTo(ledgeX - 48, sceneBottom + 80);
      ctx.lineTo(ledgeX - 88, sceneBottom + 80);
      ctx.lineTo(ledgeX - 66, ledgeY + 150);
      ctx.lineTo(ledgeX - 54, ledgeY + 72);
      ctx.lineTo(ledgeX - 32, ledgeY + 26);
      ctx.closePath();
      ctx.fillStyle = P.steelDk;
      ctx.fill();

      // Upper-left sunlit stone top slab
      ctx.beginPath();
      ctx.moveTo(sceneLeft - 60, ledgeY);
      ctx.lineTo(ledgeX - 8, ledgeY);
      ctx.lineTo(ledgeX + 4, ledgeY + 14);
      ctx.lineTo(ledgeX - 18, ledgeY + 24);
      ctx.lineTo(sceneLeft - 60, ledgeY + 24);
      ctx.closePath();
      ctx.fillStyle = P.steelLt;
      ctx.fill();

      // Specular highlight bar on top lip
      ctx.fillStyle = P.parchment;
      ctx.fillRect(sceneLeft - 20, ledgeY + 3, (ledgeX - 18) - (sceneLeft - 20), 4.5);

      // Carved stone cracks & blocky strata
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Top slab underside line
      ctx.beginPath();
      ctx.moveTo(sceneLeft - 60, ledgeY + 24);
      ctx.lineTo(ledgeX - 18, ledgeY + 24);
      ctx.lineTo(ledgeX + 2, ledgeY + 14);
      ctx.stroke();

      // Vertical fracture lines
      ctx.beginPath();
      ctx.moveTo(ledgeX - 75, ledgeY + 24);
      ctx.lineTo(ledgeX - 82, ledgeY + 62);
      ctx.lineTo(ledgeX - 68, ledgeY + 94);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ledgeX - 165, ledgeY + 24);
      ctx.lineTo(ledgeX - 158, ledgeY + 75);
      ctx.lineTo(ledgeX - 178, ledgeY + 128);
      ctx.stroke();

      // Small protruding rock shelf
      ctx.beginPath();
      ctx.moveTo(ledgeX - 24, ledgeY + 95);
      ctx.lineTo(ledgeX - 110, ledgeY + 102);
      ctx.lineTo(ledgeX - 124, ledgeY + 122);
      ctx.stroke();

      // Outer heavy cliff silhouette ink
      ctx.beginPath();
      ctx.moveTo(sceneLeft - 60, ledgeY);
      ctx.lineTo(ledgeX - 8, ledgeY);
      ctx.lineTo(ledgeX + 6, ledgeY + 12);
      ctx.lineTo(ledgeX - 4, ledgeY + 38);
      ctx.lineTo(ledgeX - 24, ledgeY + 95);
      ctx.lineTo(ledgeX - 16, ledgeY + 170);
      ctx.lineTo(ledgeX - 48, sceneBottom + 80);
      inkStroke(4.5);

      // Small broken ancient column base on far left for Greek flavor
      const colX = ledgeX - 295;
      ctx.fillStyle = P.parchment;
      ctx.fillRect(colX - 24, ledgeY - 26, 48, 26);
      ctx.fillStyle = P.steelLt;
      ctx.fillRect(colX + 6, ledgeY - 26, 18, 26);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 3.2;
      ctx.strokeRect(colX - 24, ledgeY - 26, 48, 26);
      // Fluting lines
      ctx.beginPath();
      ctx.moveTo(colX - 10, ledgeY - 26);
      ctx.lineTo(colX - 10, ledgeY);
      ctx.moveTo(colX + 4, ledgeY - 26);
      ctx.lineTo(colX + 4, ledgeY);
      ctx.stroke();

      ctx.restore();
    }
    function drawSpartan(pose) {
      ctx.save();
      ctx.translate(pose.x, pose.y);

      const wT = pose.windT;
      const kick = pose.kickExt;
      const chamber = pose.chamber;
      const lean = pose.lean;

      // 1. Dynamic billowing crimson cape (drawn behind body)
      ctx.save();
      ctx.translate(-10 + lean * 12, -96);
      const windAmp = 11 + kick * 12 + chamber * 6;
      const capeLen = 104 + kick * 20;
      const w1 = Math.sin(wT * 5.2) * windAmp;
      const w2 = Math.cos(wT * 4.5 - 1.2) * (windAmp * 1.2);
      const w3 = Math.sin(wT * 6.0 - 2.3) * (windAmp * 1.35);

      // Back shadow fold of cape
      ctx.beginPath();
      ctx.moveTo(2, 4);
      ctx.bezierCurveTo(-36, 10 + w1 * 0.5, -72, 28 + w2 * 0.7, -capeLen + 10, 52 + w3 * 0.7);
      ctx.lineTo(-capeLen - 8, 32 + w3 * 0.8);
      ctx.bezierCurveTo(-68, 14 + w2 * 0.5, -34, -2 + w1 * 0.4, -4, -5);
      ctx.closePath();
      ctx.fillStyle = P.redDk;
      ctx.fill();
      inkStroke(3.8);

      // Main bright crimson cape body
      ctx.beginPath();
      ctx.moveTo(6, -4);
      ctx.bezierCurveTo(-32, -4 + w1 * 0.6, -70, 8 + w2 * 0.8, -capeLen, 22 + w3 * 0.9);
      ctx.lineTo(-capeLen + 16, 48 + w2 * 0.75);
      ctx.bezierCurveTo(-58, 34 + w1 * 0.7, -26, 22 + w1 * 0.4, 2, 14);
      ctx.closePath();
      ctx.fillStyle = P.red;
      ctx.fill();
      inkStroke(4.0);

      // Cape fold line
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.quadraticCurveTo(-52, 12 + w1 * 0.6, -capeLen + 8, 34 + w3 * 0.7);
      ctx.strokeStyle = P.redDk;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // 2. Back planted leg (left leg, grounded firmly at y = 0)
      const hipX = -2 + lean * 14;
      const hipY = -56;
      drawLeg(hipX - 10, hipY, -20, -26, -24, 0, true);

      // 3. Back arm (holding round bronze Spartan shield)
      ctx.save();
      const shX = hipX - 24 - kick * 8;
      const shY = -88 - chamber * 6 + kick * 4;
      ctx.translate(shX, shY);
      ctx.rotate(-0.22 - kick * 0.25);

      // Shield outer bronze disc (angled ellipse)
      ctx.fillStyle = P.goldDk;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.ellipse(-3, -2, 13, 31, 0, 0, Math.PI * 2);
      ctx.fill();
      // Red lambda-style chevron accent
      ctx.strokeStyle = P.red;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-7, 10);
      ctx.lineTo(-2, -12);
      ctx.lineTo(4, 10);
      ctx.stroke();
      drawSpecPill(-6, -15, 2.5, 7, -0.15);
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 36, 0, 0, Math.PI * 2);
      inkStroke(4.0);
      ctx.restore();

      // 4. Torso + Leather Pteruges Skirt + Bronze Breastplate
      ctx.save();
      ctx.translate(hipX, hipY);
      ctx.rotate(lean * 0.42);

      // Leather skirt flaps (pteruges)
      ctx.fillStyle = P.leatherDk;
      drawRoundedRect(-20, -4, 40, 22, 5);
      ctx.fill();
      inkStroke(3.6);
      ctx.fillStyle = P.leather;
      for (let i = -14; i <= 10; i += 8) {
        ctx.fillRect(i, -2, 5, 17);
        ctx.strokeStyle = P.ink;
        ctx.lineWidth = 2.2;
        ctx.strokeRect(i, -2, 5, 17);
      }

      // Heroic sculpted torso (bronze cuirass / muscular chest)
      ctx.beginPath();
      ctx.moveTo(-17, -4);
      ctx.lineTo(-22, -46);
      ctx.quadraticCurveTo(0, -54, 22, -44);
      ctx.lineTo(16, -4);
      ctx.closePath();
      ctx.fillStyle = P.gold;
      ctx.fill();

      // Right-side cel shadow on cuirass
      ctx.beginPath();
      ctx.moveTo(4, -48);
      ctx.lineTo(22, -44);
      ctx.lineTo(16, -4);
      ctx.lineTo(2, -4);
      ctx.closePath();
      ctx.fillStyle = P.goldDk;
      ctx.fill();

      // Red waist sash / belt
      ctx.fillStyle = P.red;
      drawRoundedRect(-19, -11, 38, 10, 3);
      ctx.fill();
      inkStroke(3.2);

      // Cuirass outline + sculpted pec detail
      ctx.beginPath();
      ctx.moveTo(-17, -4);
      ctx.lineTo(-22, -46);
      ctx.quadraticCurveTo(0, -54, 22, -44);
      ctx.lineTo(16, -4);
      ctx.closePath();
      inkStroke(4.0);

      // Sculpted chest line
      ctx.beginPath();
      ctx.moveTo(-10, -28);
      ctx.quadraticCurveTo(2, -23, 14, -28);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      drawSpecPill(-11, -36, 4.5, 2.5, -0.3);

      // Gold cape clasp on shoulder
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.arc(-13, -44, 6.5, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(3.0);

      // 5. Head & Corinthian Helmet with Crimson Crest
      ctx.save();
      ctx.translate(2, -55);
      ctx.rotate(pose.headTilt || 0);

      // Horsehair plume crest (sweeping crimson arc)
      ctx.beginPath();
      ctx.moveTo(-14, -22);
      ctx.bezierCurveTo(-24, -48, 12, -56, 26, -34);
      ctx.bezierCurveTo(16, -30, 8, -32, 4, -26);
      ctx.bezierCurveTo(-6, -34, -22, -16, -28, -4);
      ctx.bezierCurveTo(-30, -14, -22, -20, -14, -22);
      ctx.closePath();
      ctx.fillStyle = P.red;
      ctx.fill();
      // Plume shadow underside
      ctx.beginPath();
      ctx.moveTo(-16, -18);
      ctx.quadraticCurveTo(-24, -12, -26, -4);
      ctx.quadraticCurveTo(-18, -14, -6, -24);
      ctx.closePath();
      ctx.fillStyle = P.redDk;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-14, -22);
      ctx.bezierCurveTo(-24, -48, 12, -56, 26, -34);
      ctx.bezierCurveTo(16, -30, 8, -32, 4, -26);
      ctx.bezierCurveTo(-6, -34, -22, -16, -28, -4);
      ctx.bezierCurveTo(-30, -14, -22, -20, -14, -22);
      ctx.closePath();
      inkStroke(3.6);

      // Neck & fierce jaw/beard
      ctx.fillStyle = P.skin;
      ctx.fillRect(-7, -8, 14, 14);
      ctx.fillStyle = P.ink;
      ctx.beginPath();
      ctx.moveTo(4, -6);
      ctx.lineTo(15, -4);
      ctx.lineTo(12, 6);
      ctx.lineTo(-2, 6);
      ctx.closePath();
      ctx.fill();

      // Shout mouth if roaring
      if (pose.shout > 0.2) {
        ctx.fillStyle = P.redDk;
        ctx.beginPath();
        ctx.ellipse(11, -1, 4.5, 3.5 * pose.shout, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = P.cream;
        ctx.fillRect(8, -3.5, 5, 1.8);
      }

      // Corinthian Bronze Helmet Dome
      ctx.beginPath();
      ctx.arc(0, -15, 18, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(16, -2);
      ctx.lineTo(7, -5);
      ctx.lineTo(10, -14);
      ctx.lineTo(16, -14);
      ctx.lineTo(15, -18);
      ctx.lineTo(4, -18);
      ctx.lineTo(4, -4);
      ctx.lineTo(-10, -2);
      ctx.lineTo(-17, -10);
      ctx.closePath();
      ctx.fillStyle = P.gold;
      ctx.fill();

      // Helmet shadow on right/lower cheek
      ctx.beginPath();
      ctx.arc(0, -15, 17, -0.35, 0.45);
      ctx.lineTo(15, -2);
      ctx.lineTo(7, -5);
      ctx.lineTo(9, -15);
      ctx.closePath();
      ctx.fillStyle = P.goldDk;
      ctx.fill();

      // Fierce glowing eye slit
      ctx.fillStyle = P.ink;
      ctx.fillRect(5, -18, 11, 5);
      ctx.fillStyle = P.cream;
      ctx.beginPath();
      ctx.moveTo(7, -16.5);
      ctx.lineTo(14, -17.5);
      ctx.lineTo(13, -14.5);
      ctx.closePath();
      ctx.fill();

      // Helmet specular highlight
      drawSpecPill(-6, -24, 5.5, 2.8, -0.45);

      // Helmet heavy outline
      ctx.beginPath();
      ctx.arc(0, -15, 18, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(16, -2);
      ctx.lineTo(7, -5);
      ctx.lineTo(10, -14);
      ctx.lineTo(16, -14);
      ctx.lineTo(15, -18);
      ctx.lineTo(4, -18);
      ctx.lineTo(4, -4);
      ctx.lineTo(-10, -2);
      ctx.lineTo(-17, -10);
      ctx.closePath();
      inkStroke(3.8);

      ctx.restore(); // end head

      // 6. Front arm (thrusting back for balance during kick, or braced with spear/fist)
      ctx.save();
      ctx.translate(-8, -38);
      const armAng = lerp(0.35, -0.95, chamber) + kick * 0.45;
      ctx.rotate(armAng);

      // Upper arm (skin)
      ctx.fillStyle = P.skin;
      drawRoundedRect(-7, -6, 15, 28, 6);
      ctx.fill();
      inkStroke(3.6);

      // Forearm + bronze bracer
      ctx.translate(0, 22);
      ctx.rotate(lerp(-0.9, -0.45, kick));
      ctx.fillStyle = P.gold;
      drawRoundedRect(-6.5, -4, 13, 24, 5);
      ctx.fill();
      drawSpecPill(-2, 4, 2, 5, 0);
      drawRoundedRect(-6.5, -4, 13, 24, 5);
      inkStroke(3.5);

      // Clenched fist
      ctx.fillStyle = P.skin;
      ctx.beginPath();
      ctx.arc(0, 22, 7.5, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(3.4);

      ctx.restore(); // end front arm
      ctx.restore(); // end torso

      // 7. Front KICKING LEG (right leg — chambers high then snaps straight out!)
      let kneeX, kneeY, footX, footY;
      if (kick > 0.01) {
        // Snap from chamber to full mighty front kick!
        const cKneeX = hipX + 34;
        const cKneeY = hipY - 18;
        const cFootX = hipX + 18;
        const cFootY = hipY + 12;

        const kKneeX = hipX + 46;
        const kKneeY = hipY - 12;
        const kFootX = hipX + 92;
        const kFootY = hipY - 22;

        kneeX = lerp(cKneeX, kKneeX, kick);
        kneeY = lerp(cKneeY, kKneeY, kick);
        footX = lerp(cFootX, kFootX, kick);
        footY = lerp(cFootY, kFootY, kick);
      } else if (chamber > 0.01) {
        // Lift knee up to chamber
        kneeX = lerp(hipX + 14, hipX + 34, chamber);
        kneeY = lerp(-26, hipY - 18, chamber);
        footX = lerp(18, hipX + 18, chamber);
        footY = lerp(0, hipY + 12, chamber);
      } else {
        // Planted ready stance
        kneeX = hipX + 14;
        kneeY = -26;
        footX = 18;
        footY = 0;
      }

      drawLeg(hipX + 8, hipY + 2, kneeX, kneeY, footX, footY, false);

      ctx.restore();
    }
    function drawLeg(hx, hy, kx, ky, fx, fy, isBack) {
      // Thigh (muscular skin)
      ctx.save();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 21;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(kx, ky);
      ctx.stroke();

      ctx.strokeStyle = isBack ? P.skinDk : P.skin;
      ctx.lineWidth = 13.5;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(kx, ky);
      ctx.stroke();

      // Shin + Bronze Greave
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(fx, fy - 4);
      ctx.stroke();

      ctx.strokeStyle = isBack ? P.goldDk : P.gold;
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(fx, fy - 4);
      ctx.stroke();

      // Sandal / Boot (rotated along shin direction for kick impact!)
      const ang = Math.atan2(fy - ky, fx - kx);
      ctx.translate(fx, fy - 4);
      ctx.rotate(ang - Math.PI * 0.5);
      ctx.fillStyle = P.leather;
      drawRoundedRect(-9, -4, 24, 11, 4);
      ctx.fill();
      inkStroke(3.4);
      // Sole highlight
      ctx.fillStyle = P.gold;
      ctx.fillRect(-6, 3, 18, 3);
      ctx.restore();
    }
    function drawEnvoy(pose) {
      if (pose.alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp(pose.alpha, 0, 1);
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.rot);
      ctx.scale(pose.scale, pose.scale);

      const flail = pose.flail;
      const shock = pose.shock;

      // Legs (flailing wildly when kicked off)
      const lSwing = flail > 0 ? Math.sin(state.worldTime * 22) * 0.75 * flail : 0;
      const rSwing = flail > 0 ? Math.cos(state.worldTime * 22 + 0.6) * 0.75 * flail : 0;

      drawEnvoyLeg(-9, -46, lSwing - shock * 0.25, true);
      drawEnvoyLeg(9, -46, rSwing + shock * 0.2, false);

      // Back arm
      drawEnvoyArm(-12, -88, -0.5 - shock * 1.4 + Math.sin(state.worldTime * 24) * flail * 1.1, true);

      // Royal Purple Tunic / Robe
      ctx.beginPath();
      ctx.moveTo(-16, -96);
      ctx.lineTo(16, -96);
      ctx.lineTo(22, -40);
      ctx.lineTo(-22, -40);
      ctx.closePath();
      ctx.fillStyle = P.purple;
      ctx.fill();

      // Cel shadow on right side of robe
      ctx.beginPath();
      ctx.moveTo(4, -96);
      ctx.lineTo(16, -96);
      ctx.lineTo(22, -40);
      ctx.lineTo(6, -40);
      ctx.closePath();
      ctx.fillStyle = P.purpleDk;
      ctx.fill();

      // Gold sash & hem trim
      ctx.fillStyle = P.gold;
      ctx.fillRect(-19, -48, 38, 7);
      ctx.beginPath();
      ctx.moveTo(-14, -95);
      ctx.lineTo(-4, -95);
      ctx.lineTo(18, -52);
      ctx.lineTo(8, -52);
      ctx.closePath();
      ctx.fill();
      inkStroke(2.4);

      // Tunic outer ink
      ctx.beginPath();
      ctx.moveTo(-16, -96);
      ctx.lineTo(16, -96);
      ctx.lineTo(22, -40);
      ctx.lineTo(-22, -40);
      ctx.closePath();
      inkStroke(3.8);

      // Head (facing left toward Spartan)
      ctx.save();
      ctx.translate(0, -112);
      ctx.rotate(shock * 0.22);

      // Head oval
      ctx.fillStyle = P.envoySkin;
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cel shadow
      ctx.fillStyle = P.envoySkinDk;
      ctx.beginPath();
      ctx.arc(4, 2, 12, -Math.PI * 0.4, Math.PI * 0.5);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 16, 0, 0, Math.PI * 2);
      inkStroke(3.6);

      // Pointed envoy beard
      ctx.fillStyle = P.ink;
      ctx.beginPath();
      ctx.moveTo(-12, 4);
      ctx.lineTo(-14, 15);
      ctx.lineTo(-5, 19);
      ctx.lineTo(3, 12);
      ctx.closePath();
      ctx.fill();

      // Ornate gold-banded envoy cap / turban
      ctx.fillStyle = P.parchment;
      ctx.beginPath();
      ctx.ellipse(1, -13, 17, 10, -0.1, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(3.5);
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.arc(-8, -14, 5, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(2.5);

      // Expressive eyes (smug -> wide-eyed terror!)
      ctx.fillStyle = P.cream;
      const eyeR = 3.2 + shock * 2.8;
      ctx.beginPath();
      ctx.arc(-7, -3, eyeR, 0, Math.PI * 2);
      ctx.fill();
      inkStroke(2.0);
      ctx.fillStyle = P.ink;
      ctx.beginPath();
      ctx.arc(-8, -3, 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Open screaming mouth when shocked / falling
      if (shock > 0.25) {
        ctx.fillStyle = P.redDk;
        ctx.beginPath();
        ctx.ellipse(-7, 7, 4.5, 5.5 * shock, 0, 0, Math.PI * 2);
        ctx.fill();
        inkStroke(2.0);
      }

      ctx.restore(); // end head

      // Front arm (holding scroll during standoff, flailing when kicked)
      const frontArmAng = flail > 0
        ? (-1.6 + Math.cos(state.worldTime * 26) * 1.15)
        : (shock > 0.15 ? -2.2 : (-0.85 + Math.sin(pose.gesture * 5) * 0.25));
      drawEnvoyArm(10, -88, frontArmAng, false, pose.holdScroll);

      ctx.restore();
    }
    function drawEnvoyLeg(x, y, ang, isBack) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 40);
      ctx.stroke();

      ctx.strokeStyle = isBack ? P.envoySkinDk : P.envoySkin;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 40);
      ctx.stroke();

      // Turned-up leather sandal
      ctx.fillStyle = P.leatherDk;
      drawRoundedRect(-12, 36, 18, 9, 4);
      ctx.fill();
      inkStroke(2.8);
      ctx.restore();
    }
    function drawEnvoyArm(x, y, ang, isBack, holdScroll) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 32);
      ctx.stroke();

      ctx.strokeStyle = isBack ? P.envoySkinDk : P.envoySkin;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 32);
      ctx.stroke();

      if (holdScroll) {
        // Rolled parchment scroll in hand
        ctx.save();
        ctx.translate(-3, 33);
        ctx.rotate(0.45);
        ctx.fillStyle = P.cream;
        drawRoundedRect(-11, -5, 22, 10, 3);
        ctx.fill();
        inkStroke(2.6);
        ctx.fillStyle = P.red;
        ctx.fillRect(-2, -5, 4, 10);
        ctx.restore();
      }
      ctx.restore();
    }
    function drawImpactStarburst(x, y, progress) {
      if (progress <= 0 || progress >= 1) return;
      ctx.save();
      ctx.translate(x, y);
      const sc = easeOutBack(Math.min(1, progress * 2.4)) * (1 - Math.max(0, (progress - 0.55) / 0.45));
      ctx.scale(sc, sc);
      ctx.rotate(progress * 0.45);

      // Outer crimson shockwave ring
      ctx.strokeStyle = P.cream;
      ctx.lineWidth = 5 * (1 - progress);
      ctx.beginPath();
      ctx.arc(0, 0, 26 + progress * 75, 0, Math.PI * 2);
      ctx.stroke();

      // Spiky comic burst
      const spikes = 10;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const r = (i % 2 === 0) ? 54 : 22;
        const a = (i * Math.PI) / spikes;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = P.gold;
      ctx.fill();
      inkStroke(3.8);

      // Inner bright cream burst
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const r = (i % 2 === 0) ? 31 : 12;
        const a = (i * Math.PI) / spikes + 0.15;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = P.cream;
      ctx.fill();
      ctx.restore();
    }
    function drawParticles() {
      for (let i = 0; i < state.echoRings.length; i++) {
        const r = state.echoRings[i];
        const p = r.life / r.maxLife;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.strokeStyle = P.cream;
        ctx.lineWidth = 3 * (1 - p);
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, 12 + p * 54, 5 + p * 18, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < state.particles.length; i++) {
        const pt = state.particles[i];
        const p = pt.life / pt.maxLife;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.globalAlpha = 1 - p * p;

        if (pt.kind === 'pebble') {
          ctx.rotate(pt.rot);
          ctx.fillStyle = P.steelDk;
          ctx.fillRect(-pt.r, -pt.r * 0.75, pt.r * 2, pt.r * 1.5);
          ctx.strokeStyle = P.ink;
          ctx.lineWidth = 2.2;
          ctx.strokeRect(-pt.r, -pt.r * 0.75, pt.r * 2, pt.r * 1.5);
        } else {
          const rad = pt.r * (0.65 + p * 0.75);
          ctx.fillStyle = pt.kind === 'poof' ? P.cream : P.parchment;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = P.ink;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
        ctx.restore();
      }

      if (state.scrollProp) {
        const s = state.scrollProp;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = P.cream;
        drawRoundedRect(-12, -5, 24, 10, 3);
        ctx.fill();
        inkStroke(2.6);
        ctx.fillStyle = P.red;
        ctx.fillRect(-2.5, -5, 5, 10);
        ctx.restore();
      }

      if (state.sandalProp) {
        const s = state.sandalProp;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = P.leather;
        drawRoundedRect(-10, -4.5, 20, 9, 3.5);
        ctx.fill();
        inkStroke(2.6);
        ctx.restore();
      }
    }
    function render() {
      const W = KICK_FULL.w, H = KICK_FULL.h;
      if (!home) drawBackdrop(W, H, state.worldTime);
      // Responsive scene camera scaling (virtual stage ~ 760 x 440)
      const scale = Math.min(W / 760, H / 440);
      const originX = W * 0.44;
      const originY = H * 0.62;
      // Screen shake offset on impact
      let sx = 0, sy = 0;
      if (state.shakeTime > 0) {
        const mag = (home ? 0.35 : 1) * state.shakeIntensity * (state.shakeTime / 0.28);
        sx = (Math.random() - 0.5) * 2 * mag;
        sy = (Math.random() - 0.5) * 2 * mag;
      }
      ctx.save();
      if (home) ctx.translate(sx, sy);                 // the locker shelf is the ledge: scene units, no cliff
      else { ctx.translate(originX + sx, originY + sy); ctx.scale(scale, scale); }
      const ledgeX = 28;
      const ledgeY = 0;
      const sceneLeft = -originX / scale - 40;
      const sceneBottom = (H - originY) / scale + 40;
      // Compute animation poses from cycleTime
      const ct = state.cycleTime;
      const spartanPose = {
        x: -102,
        y: ledgeY,
        lean: 0,
        chamber: 0,
        kickExt: 0,
        headTilt: 0,
        shout: 0,
        windT: state.worldTime
      };
      const envoyPose = {
        x: -4,
        y: ledgeY,
        rot: 0,
        scale: 1,
        flail: 0,
        shock: 0,
        gesture: ct,
        holdScroll: true,
        alpha: 1
      };
      let burstProgress = 0;
      let phaseName = 'STANDOFF';
      if (ct < T_STANDOFF_END) {
        // Phase 1: Standoff — Envoy waves scroll, Spartan breathes steadily
        phaseName = 'STANDOFF';
        spartanPose.lean = Math.sin(ct * 3.5) * 0.04;
        envoyPose.x = -6 + Math.sin(ct * 4) * 2;
        envoyPose.shock = ct > 0.68 ? easeInOutQuad((ct - 0.68) / 0.27) * 0.45 : 0;
      } else if (ct < T_WINDUP_END) {
        // Phase 2: Spartan steps in and chambers the front kick!
        phaseName = 'WIND-UP';
        const p = (ct - T_STANDOFF_END) / (T_WINDUP_END - T_STANDOFF_END);
        const ep = easeInOutQuad(p);
        spartanPose.x = lerp(-102, -88, ep);
        spartanPose.lean = lerp(0, -0.34, ep);
        spartanPose.chamber = ep;
        spartanPose.headTilt = lerp(0, 0.14, ep);
        spartanPose.shout = easeOutCubic(p);
        envoyPose.x = lerp(-6, 4, ep);
        envoyPose.shock = lerp(0.45, 1.0, ep);
        envoyPose.holdScroll = true;
      } else if (ct < T_HITSTOP_END) {
        // Phase 3: SNAP KICK & IMPACT HIT-STOP!
        phaseName = 'IMPACT!';
        const snapP = clamp((ct - T_WINDUP_END) / (T_IMPACT - T_WINDUP_END), 0, 1);
        const kickVal = easeOutCubic(snapP);
        spartanPose.x = lerp(-88, -74, kickVal);
        spartanPose.lean = lerp(-0.34, -0.22, kickVal);
        spartanPose.chamber = 1;
        spartanPose.kickExt = kickVal;
        spartanPose.shout = 1;
        envoyPose.x = lerp(4, 34, kickVal);
        envoyPose.y = lerp(0, -10, kickVal);
        envoyPose.rot = lerp(0, 0.35, kickVal);
        envoyPose.shock = 1;
        envoyPose.flail = kickVal;
        envoyPose.holdScroll = snapP < 0.7;
        if (ct >= T_IMPACT) {
          burstProgress = (ct - T_IMPACT) / 0.42;
        }
      } else if (ct < T_FALL_END) {
        // Phase 4: Parabolic launch and tumble into the abyss!
        phaseName = 'FALLING';
        const fallT = ct - T_HITSTOP_END;
        const fallDur = T_FALL_END - T_HITSTOP_END;
        const fp = clamp(fallT / fallDur, 0, 1);
        // Spartan holds kick follow-through briefly, then lowers leg smoothly
        const recoverP = clamp((fallT - 0.32) / 0.55, 0, 1);
        const er = easeInOutQuad(recoverP);
        spartanPose.x = lerp(-74, -84, er);
        spartanPose.lean = lerp(-0.22, 0.16, er);
        spartanPose.chamber = 1 - er;
        spartanPose.kickExt = Math.max(0, 1 - er * 1.4);
        spartanPose.headTilt = lerp(0.05, 0.25, er); // peers down over ledge
        spartanPose.shout = Math.max(0, 1 - fallT * 2.4);
        // Envoy ballistic arc off the cliff!
        envoyPose.x = 34 + 195 * fallT - 12 * fallT * fallT;
        envoyPose.y = -10 - 155 * fallT + 310 * fallT * fallT;
        envoyPose.rot = 0.35 + fallT * 6.8;
        envoyPose.scale = clamp(1 - fp * 0.55, 0.35, 1);
        envoyPose.shock = 1;
        envoyPose.flail = 1;
        envoyPose.holdScroll = false;
        envoyPose.alpha = fp > 0.78 ? 1 - (fp - 0.78) / 0.22 : 1;
        if (ct - T_IMPACT < 0.42) {
          burstProgress = (ct - T_IMPACT) / 0.42;
        }
      } else if (ct < T_VICTORY_END) {
        // Phase 5: Spartan admires the drop and steps back to ready stance
        phaseName = 'VICTORY';
        const p = (ct - T_FALL_END) / (T_VICTORY_END - T_FALL_END);
        const ep = easeInOutQuad(p);
        spartanPose.x = lerp(-84, -102, ep);
        spartanPose.lean = lerp(0.16, 0, ep);
        spartanPose.headTilt = lerp(0.25, 0, ep);
        envoyPose.alpha = 0;
      } else {
        // Phase 6: Next envoy briskly hops/walks back onto the ledge for seamless loop
        phaseName = 'NEXT CHALLENGER';
        const p = (ct - T_VICTORY_END) / (CYCLE_DURATION - T_VICTORY_END);
        const ep = easeOutBack(p);
        envoyPose.x = lerp(120, -6, clamp(ep, 0, 1.05));
        envoyPose.y = -Math.abs(Math.sin(p * Math.PI * 2)) * 22;
        envoyPose.rot = lerp(-0.18, 0, clamp(p * 1.2, 0, 1));
        envoyPose.alpha = clamp(p * 3.5, 0, 1);
        envoyPose.holdScroll = true;
      }
      state.phase = phaseName;
      if (home && ct >= T_HITSTOP_END && ct < T_FALL_END) envoyPose.alpha = clamp((262 - envoyPose.y) / 70, 0, 1);   // gone before the bottle below
      // Draw cliff first, then characters, then impact starburst & particles
      if (!home) drawCliffLedge(ledgeX, ledgeY, sceneLeft, sceneBottom);
      drawEnvoy(envoyPose);
      drawSpartan(spartanPose);
      if (burstProgress > 0 && burstProgress < 1) {
        drawImpactStarburst(16, -64, burstProgress);
      }
      drawParticles();
      ctx.restore();
    }

    function update(step) {
      if (!state.playing) return;
      const dt = step * state.speed;
      state.worldTime += dt;
      state.cycleTime += dt;
      // Trigger impact burst + SFX + shake right at T_IMPACT
      if (!state.impactTriggeredThisCycle && state.cycleTime >= T_IMPACT) {
        state.impactTriggeredThisCycle = true;
        state.kicks += 1;
        state.shakeTime = 0.28;
        state.shakeIntensity = 11;
        spawnImpactBurst(20, -64);
        spawnFootDust(-92, 0);
        playKickSFX();
      }
      // Trigger distant abyss poof when envoy vanishes down below
      if (!state.splashTriggeredThisCycle && state.cycleTime >= T_FALL_END - 0.35) {
        state.splashTriggeredThisCycle = true;
        if (!home) spawnAbyssPoof(285, 225);
        playDistantPoofSFX();
      }
      // Loop seamlessly
      if (state.cycleTime >= CYCLE_DURATION) {
        state.cycleTime -= CYCLE_DURATION;
        state.impactTriggeredThisCycle = false;
        state.splashTriggeredThisCycle = false;
      }
      if (state.shakeTime > 0) {
        state.shakeTime = Math.max(0, state.shakeTime - step);
      }
      updateParticles(dt);
      if (home) {                                      // the props are gone before they reach the edge of the canvas
        ['scrollProp', 'sandalProp'].forEach(function (k) { if (state[k] && (state[k].y > 235 || state[k].x > 315)) state[k] = null; });
        state.particles = state.particles.filter(function (q) { return q.y < 240 && q.x < 325; });
      }
    }
    function kick() {
      state.playing = true;
      state.cycleTime = T_STANDOFF_END + 0.02;
      state.impactTriggeredThisCycle = state.splashTriggeredThisCycle = false;
    }
    function quiet() {
      state.soundOn = false;
      if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
      audioCtx = null;
    }
    return liveHost(canvas, opts, KICK_CROP, {
      update: update, poke: kick, quiet: quiet,
      draw: function (c) { ctx = c; render(); },
      moved: function (inLocker) { home = inLocker; state.particles = []; state.echoRings = []; },
      labels: function () { return { speed: 'Speed: ' + SPEEDS[speed][0], pause: state.playing ? 'Pause' : 'Play', sound: 'Sound: ' + (state.soundOn ? 'On' : 'Off') }; },
      counts: function () { return { on: state.playing, kicks: state.kicks, phase: state.phase }; },
      act: function (name) {
        if (name === 'kick') { kick(); return {}; }
        if (name === 'speed') { speed = (speed + 1) % SPEEDS.length; state.speed = SPEEDS[speed][1]; return {}; }
        if (name === 'pause') { state.playing = !state.playing; return { pressed: !state.playing }; }
        if (name === 'sound') { state.soundOn = !state.soundOn; if (state.soundOn) ensureAudio(); return { pressed: state.soundOn }; }
      }
    });
  }

  // ===========================================================================
  // Iron Man helmet (the Waivers locker)
  // The supplied picture is a still (tools/make_locker_art.py), so the motion is drawn here: the eyes flicker on, breathe
  // and now and then flare, with light on the faceplate. Coordinates are the pixels of the picture.
  // ===========================================================================
  var IRON_CROP = { x: 0, y: 0, w: 372, h: 512 };
  var IRON_FULL = { x: 0, y: 0, w: 900, h: 560 };
  var IRON_SRC = 'img/trophy-case/live/iron-man-helmet.webp';

  function createIronHelmet(canvas, opts) {
    var ctx, INK = '#1B1208', TINTS = [['Arc White', '#EAFBFF', '#7FE3FF'], ['Gold', '#FFF6D0', '#FFC63D'], ['Red Alert', '#FFE3DC', '#FF4A36']], tint = 0;
    var EYES = [[[85, 187], [157, 207], [164, 234], [117, 241], [87, 227], [83, 200]], [[285, 186], [215, 206], [207, 233], [257, 240], [281, 229], [288, 197]]];
    var on = true, auto = true, t = 0, sinceOn = 0, level = 1, flare = 0, scan = -1, wait = 5, soundOn = false, audioCtx = null;
    var img = new Image(), ready = false, whenReady = null;
    img.onload = function () { ready = true; if (whenReady) whenReady(); };
    img.src = IRON_SRC;

    function tone(from, to, len, vol) {
      if (!soundOn) return;
      if (!audioCtx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; audioCtx = new AC(); }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain(), now = audioCtx.currentTime;
      o.type = 'sine';
      o.frequency.setValueAtTime(from, now); o.frequency.exponentialRampToValueAtTime(to, now + len);
      g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(vol, now + 0.04); g.gain.exponentialRampToValueAtTime(0.001, now + len);
      o.connect(g); g.connect(audioCtx.destination); o.start(now); o.stop(now + len + 0.02);
    }
    function power() { on = !on; sinceOn = 0; flare = 0; scan = -1; tone(on ? 140 : 520, on ? 760 : 90, 0.55, 0.12); }
    function blast() { if (!on) { power(); return; } flare = 1; tone(900, 260, 0.4, 0.14); }
    function sweep() { if (!on) power(); scan = 0; tone(420, 640, 0.9, 0.06); }
    function update(dt) {
      t += dt; sinceOn += dt;
      flare = Math.max(0, flare - dt * 1.3);
      if (scan >= 0) { scan += dt / 1.3; if (scan > 1) scan = -1; }
      if (auto) {
        wait -= dt;
        if (wait <= 0) {
          if (!on) { power(); wait = 5; } else { [blast, sweep, power][Math.floor(Math.random() * 3)](); wait = on ? 4 + Math.random() * 3 : 1.4; }
        }
      }
      // two flickers as the eyes come on
      var up = sinceOn < 0.08 ? 0.7 : sinceOn < 0.2 ? 0.1 : sinceOn < 0.3 ? 0.9 : sinceOn < 0.4 ? 0.3 : 0.86 + 0.14 * Math.sin(t * 2.2);
      level = on ? up : Math.max(0, level - dt * 3.2);
    }
    function path(p, grow) {
      var cx = 0, cy = 0;
      p.forEach(function (q) { cx += q[0] / p.length; cy += q[1] / p.length; });
      ctx.beginPath();
      p.forEach(function (q, i) { ctx[i ? 'lineTo' : 'moveTo'](cx + (q[0] - cx) * grow, cy + (q[1] - cy) * grow); });
      ctx.closePath();
    }
    function drawHelmet() {
      if (!ready) return;
      ctx.drawImage(img, 0, 0, 372, 512);
      if (level <= 0.02) return;
      var hot = TINTS[tint][1], glow = TINTS[tint][2], k = level * (1 + flare * 0.9);
      ctx.save();
      ctx.lineJoin = 'round';
      EYES.forEach(function (p) {
        ctx.globalAlpha = 0.16 * Math.min(1.6, k); ctx.fillStyle = glow;      // light on the faceplate, in flat steps
        path(p, 1.75 + flare * 0.7); ctx.fill();
        path(p, 1.38 + flare * 0.35); ctx.fill();
        ctx.globalAlpha = Math.min(1, level); path(p, 1); ctx.fill();
        ctx.fillStyle = hot; path(p, 0.7 + 0.25 * Math.min(1, flare + 0.1 * level)); ctx.fill();
        ctx.globalAlpha = 1; path(p, 1); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      });
      if (scan >= 0) {                                                        // a bright line runs down the faceplate
        ctx.beginPath(); ctx.moveTo(58, 165); ctx.lineTo(90, 143); ctx.lineTo(186, 180); ctx.lineTo(282, 143); ctx.lineTo(314, 165); ctx.lineTo(310, 246); ctx.lineTo(262, 290); ctx.lineTo(246, 362); ctx.lineTo(236, 402); ctx.lineTo(222, 414); ctx.lineTo(150, 414); ctx.lineTo(134, 398); ctx.lineTo(126, 362); ctx.lineTo(106, 280); ctx.lineTo(60, 246); ctx.closePath(); ctx.clip();
        ctx.fillStyle = glow; ctx.globalAlpha = 0.3; ctx.fillRect(40, 130 + scan * 290, 292, 26);
        ctx.fillStyle = hot; ctx.globalAlpha = 0.85; ctx.fillRect(40, 153 + scan * 290, 292, 4);
      }
      ctx.restore();
    }
    function drawRoom() {
      var i;
      ctx.fillStyle = '#5B626B'; ctx.fillRect(0, 0, 900, 560);
      ctx.fillStyle = '#4B525A'; ctx.fillRect(0, 0, 900, 90);
      ctx.strokeStyle = '#3B4149'; ctx.lineWidth = 4;
      for (i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(60 + i * 130, 0); ctx.lineTo(60 + i * 130, 470); ctx.stroke(); }
      if (level > 0.02) {                                                     // the eyes light the wall behind
        ctx.fillStyle = TINTS[tint][2];
        [330, 250].forEach(function (r) { ctx.globalAlpha = 0.07 * level + 0.08 * flare; ctx.beginPath(); ctx.arc(450, 235, r * (1 + flare * 0.15), 0, 7); ctx.fill(); });
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#7A5E48'; ctx.fillRect(0, 470, 900, 90);
      ctx.fillStyle = '#574131'; ctx.fillRect(0, 512, 900, 48);
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      [470, 512].forEach(function (y) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(900, y); ctx.stroke(); });
    }
    return liveHost(canvas, opts, IRON_CROP, {
      update: update, poke: blast,
      ready: function (fn) { whenReady = fn; if (ready) fn(); },
      draw: function (c, crop, inLocker) {
        ctx = c;
        if (inLocker) { drawHelmet(); return; }
        drawRoom();
        ctx.save(); ctx.translate(268, 8); ctx.scale(0.98, 0.98); drawHelmet(); ctx.restore();
      },
      labels: function () { return { eyes: 'Eyes: ' + TINTS[tint][0], auto: 'Auto: ' + (auto ? 'ON' : 'OFF'), sound: 'Sound: ' + (soundOn ? 'On' : 'Off') }; },
      counts: function () { return { on: on, eyes: TINTS[tint][0] }; },
      act: function (name) {
        if (name === 'blast') { blast(); return {}; }
        if (name === 'scan') { sweep(); return {}; }
        if (name === 'power') { power(); wait = 6; return {}; }
        if (name === 'eyes') { tint = (tint + 1) % TINTS.length; return {}; }
        if (name === 'auto') { auto = !auto; wait = 3; return { pressed: auto }; }
        if (name === 'sound') { soundOn = !soundOn; tone(300, 700, 0.3, 0.1); return { pressed: soundOn }; }
      },
      quiet: function () {
        soundOn = false;
        if (audioCtx && audioCtx.close) { try { audioCtx.close(); } catch (e) { /* already closed */ } }
        audioCtx = null;
      }
    });
  }

  window.GNLive = window.GNLive || {};
  window.GNLive.createFishTank = createFishTank;
  window.GNLive.CABINET_CROP = CABINET_CROP;
  window.GNLive.FULL_CROP = FULL_CROP;

  // What js/trophy-case.js needs to host each live widget: how to build it, which part of the scene
  // shows in the locker, the full-view buttons and the status line.
  window.GNLive.kinds = {
    fishtank: {
      create: createFishTank, crop: CABINET_CROP, full: FULL_CROP, title: 'Fish tank',
      hint: 'Click or tap anywhere inside the tank to drop fish food. Esc goes back to the locker.',
      canvasLabel: 'Animated fish tank. Click or tap to drop food.',
      buttons: [['feed', 'Feed Fish', ''], ['burst', 'Bubble Burst', 'b'], ['add', '+ Add Fish', 'g'], ['tap', 'Tap Glass', 'p'], ['night', 'Night Lamp', 's'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return c.fish + ' Fish \u00b7 ' + c.fed + ' Fed'; }
    },
    doompc: {
      create: createDoomPc, crop: DOOM_CROP, full: DOOM_FULL, title: '1998 PC',
      hint: 'Click the screen to fire. Turn Auto Demo off to steer with WASD or the arrow keys and fire with Space. Esc goes back to the locker.',
      canvasLabel: 'A 1998 PC playing a Doom-style shooter. Click to fire.',
      buttons: [['fire', 'Fire!', 'r'], ['demo', 'Auto Demo: ON', ''], ['weapon', 'Weapon: Shotgun', 'b'], ['scanlines', 'Scanlines: ON', 'p'], ['power', 'Power: ON', 'g'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return 'Frags ' + c.frags + ' \u00b7 HP ' + c.hp + '%'; }
    },
    ncaatv: {
      create: createNcaaTv, crop: NCAA_CROP, full: NCAA_FULL, title: 'NCAA Football on an Xbox 360',
      hint: 'Click the TV or press Space to snap the ball and throw. Watch the controller react. Esc goes back to the locker.',
      canvasLabel: 'A CRT TV playing NCAA Football 2012 with an Xbox 360 and a controller. Click to snap the ball.',
      buttons: [['snap', 'Snap / Pass!', 'p'], ['play', 'Play: Deep Pass', ''], ['auto', 'Auto Play: ON', 'b'], ['scanlines', 'Scanlines: ON', 's'], ['power', 'Power: ON', 'g'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return 'ECU ' + c.ecu + ' \u2013 ' + c.opp + ' \u00b7 Q4'; }
    },
    dvdtv: {
      create: createDvdTv, crop: DVDTV_CROP, full: DVDTV_FULL, title: 'TV and DVD player',
      hint: 'Click the TV or the DVD stack to switch movies. Space pauses and resumes. Esc goes back to the locker.',
      canvasLabel: 'A CRT TV and DVD player cycling through five DVDs. Click to switch movies.',
      buttons: [['next', 'Next DVD \u00bb', ''], ['play', 'Pause', 'b'], ['auto', 'Auto Cycle: ON', 'p'], ['scanlines', 'Scanlines: ON', 's'], ['power', 'Power: ON', 'g'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return 'DVD ' + c.idx + '/' + c.total + ' \u00b7 ' + c.title; }
    },
    bass: {
      create: createBassMount, crop: BASS_CROP, full: BASS_FULL, title: 'Singing bass',
      hint: 'Click the red button or the bass to start a song. Turn Sound on for the tunes. Esc goes back to the locker.',
      canvasLabel: 'A wall-mounted singing largemouth bass. Click to start a song.',
      buttons: [['sing', 'Press Red Button!', 'r'], ['song', 'Tune: River Funk', ''], ['flop', 'Tail Flap', 'g'], ['auto', 'Auto Sing: ON', 'b'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return (c.singing ? 'Singing' : 'Standby') + ' \u00b7 ' + c.tune; }
    },
    tubeman: {
      create: createTubeMan, crop: TUBE_CROP, full: TUBE_FULL, title: 'Inflatable tube man',
      hint: 'Click anywhere to blast him with a wind gust. Turn the blower off to watch him deflate. Esc goes back to the locker.',
      canvasLabel: 'A wacky inflatable arm-flailing tube man. Click to blast him with a gust.',
      buttons: [['gust', 'Big Gust!', ''], ['wind', 'Wind: Wacky', 'b'], ['color', 'Color: Red', 'r'], ['blower', 'Blower: ON', 'g'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return c.on ? 'Blower on \u00b7 ' + c.wind : 'Blower off \u00b7 deflated'; }
    },
    laptop: {
      create: createCodeLaptop, crop: LAPTOP_CROP, full: LAPTOP_FULL, title: 'Coding laptop',
      hint: 'Click the laptop to trigger a live build. Space pauses and resumes typing. Turn Sound on for key clicks. Esc goes back to the locker.',
      canvasLabel: 'A laptop with code being typed on its screen. Click to trigger a build.',
      buttons: [['build', 'Run Build!', 'g'], ['mode', 'Code: App Build', 'b'], ['speed', 'Speed: Normal', ''], ['pause', 'Pause', 'p'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return (c.running ? 'Running' : 'Paused') + ' \u00b7 ' + c.lines + ' lines'; }
    },
    trex: {
      create: createWindUpRex, crop: REX_CROP, full: REX_FULL, title: 'Wind-up T-Rex',
      hint: 'Click the T-Rex or press Space to make it roar. Wind Up! sends it into turbo stomp. Esc goes back to the locker.',
      canvasLabel: 'A chunky wind-up plastic T-Rex toy stomping on the shelf. Click to make it roar.',
      buttons: [['roar', 'ROAR & Chomp!', 'r'], ['wind', 'Wind Up!', ''], ['color', 'Color: Green', 'g'], ['auto', 'Auto Stomp: ON', 'b'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return { roar: 'ROARING!', turbo: 'TURBO WIND-UP', stomp: 'STOMPING', standby: 'STANDBY' }[c.state] + ' \u00b7 ' + c.name.toUpperCase(); }
    },
    sawmill: {
      create: createBonsaiSawmill, crop: SAW_CROP, full: SAW_FULL, title: 'Bonsai lumberjack sawmill',
      hint: 'Click anywhere to jump to the next stage. Space pauses and resumes. Bundle Stack empties the lumber shed and regrows the bonsai. Esc goes back to the locker.',
      canvasLabel: 'A miniature lumberjack saws a bonsai tree, mills planks and stacks them in a lumber shed. Click to jump to the next stage.',
      buttons: [['step', 'Next Stage \u00bb', ''], ['speed', 'Speed: Normal', 'b'], ['clear', 'Bundle Stack', 'g'], ['pause', 'Pause', 'p'], ['sound', 'Sound: Off', 's']],
      status: function (c) {
        var l = { sawing: 'SAWING BONSAI', carry_log: 'HAULING LOG', milling: 'MILLING PLANK', carry_plank: 'CARRYING PLANK', storing: 'STORING WOOD', 'return': 'HEADING BACK' };
        return (c.running ? l[c.stage] : 'PAUSED') + ' \u00b7 ' + c.planks + ' PLANKS';
      }
    },
    skycar: {
      create: createSkyCar, crop: SKYCAR_CROP, full: SKYCAR_FULL, title: 'Pedal-powered sky car',
      hint: 'Click the car or press Space to pedal harder. Esc goes back to the locker.',
      canvasLabel: 'A rider pedals a small red car that hangs from a steel rail. Click to pedal harder.',
      buttons: [['boost', 'Pedal Boost!', ''], ['turn', 'Turn Around', 'b'], ['pace', 'Pace: Cruise', 'g'], ['pause', 'Pause', 'p'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return c.on ? c.mph + ' MPH' : 'PAUSED'; }
    },
    rotor: {
      create: createRotor, crop: ROTOR_CROP, full: ROTOR_FULL, title: 'Fairground Rotor ride',
      hint: 'Click the ride or press Space to drop the floor. Auto Ride runs the whole ride again. Esc goes back to the locker.',
      canvasLabel: 'A toy fairground Rotor ride: the drum spins, the floor drops and the riders stick to the wall. Click to drop the floor.',
      buttons: [['floor', 'Drop / Raise Floor', ''], ['spin', 'Spin: Fast', 'r'], ['auto', 'Auto Ride: ON', 'g'], ['scene', 'Scene: Shelf', 'b'], ['pause', 'Pause', 'p'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return c.rpm + ' RPM \u00b7 FLOOR ' + (c.dropped ? 'DROPPED!' : 'UP'); }
    },
    spartan: {
      create: createSpartanKick, crop: KICK_CROP, full: KICK_FULL, title: 'Spartan ledge kick',
      hint: 'Click or press Space to kick right now. Esc goes back to the locker.',
      canvasLabel: 'A Spartan kicks a messenger off a ledge, over and over. Click to kick now.',
      buttons: [['kick', 'Kick Now!', 'r'], ['speed', 'Speed: Normal', ''], ['pause', 'Pause', 'p'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return c.phase + ' \u00b7 ' + c.kicks + (c.kicks === 1 ? ' KICK' : ' KICKS'); }
    },
    ironman: {
      create: createIronHelmet, crop: IRON_CROP, full: IRON_FULL, title: 'Iron Man helmet',
      hint: 'Click the helmet or press Space to flare the eyes. Esc goes back to the locker.',
      canvasLabel: 'An Iron Man helmet on a stand with glowing eyes. Click to flare them.',
      buttons: [['blast', 'Flare!', ''], ['scan', 'Scan', 'b'], ['power', 'Power', 'g'], ['eyes', 'Eyes: Arc White', 'r'], ['auto', 'Auto: ON', 'p'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return c.on ? 'ONLINE \u00b7 ' + c.eyes.toUpperCase() : 'POWERED DOWN'; }
    },
    train: {
      create: createToyTrain, crop: TRAIN_CROP, full: TRAIN_FULL, title: 'Toy train',
      hint: 'Click the train or press Space to send it off. Turn Sound on for the whistle. Esc goes back to the locker.',
      canvasLabel: 'A smiling blue toy steam train with turning wheels and puffs of steam. Click to send it off.',
      buttons: [['go', 'All Aboard!', ''], ['whistle', 'Whistle', 'r'], ['speed', 'Speed: Normal', 'b'], ['auto', 'Auto Run: ON', 'g'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return (c.moving ? 'ROLLING' : 'AT THE STATION') + ' \u00b7 ' + c.trips + (c.trips === 1 ? ' TRIP' : ' TRIPS'); }
    },
    robots: {
      create: createBoxingRobots, crop: ROBOTS_CROP, full: ROBOTS_FULL, title: 'Boxing robots',
      hint: 'Click a robot to make it punch, or use the left and right arrow keys. Space lands the knockout. Esc goes back to the locker.',
      canvasLabel: 'A red and a blue toy robot boxing in a yellow ring. Click a robot to make it punch.',
      buttons: [['ko', 'Knockout!', ''], ['red', 'Red Jab', 'r'], ['blue', 'Blue Jab', 'b'], ['auto', 'Auto Fight: ON', 'g'], ['sound', 'Sound: Off', 's']],
      status: function (c) { return { guard: 'GUARD UP', red: 'RED JABS', blue: 'BLUE JABS', ko: 'KNOCKOUT!', win: 'RED WINS' }[c.pose] + ' \u00b7 ' + c.knockouts + (c.knockouts === 1 ? ' KNOCKOUT' : ' KNOCKOUTS'); }
    }
  };
})();
