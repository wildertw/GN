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
    }
  };
})();
