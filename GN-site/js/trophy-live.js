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

  window.GNLive = window.GNLive || {};
  window.GNLive.createFishTank = createFishTank;
  window.GNLive.CABINET_CROP = CABINET_CROP;
  window.GNLive.FULL_CROP = FULL_CROP;
})();
