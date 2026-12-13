'use strict';

// Scroll sets camera depth. Time only drives the slow tumble of paper and dust.
window.createPassage = function (canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let width, height, scale, travel, leg, position, frame, lastTick = 0;
  let paused = true, inView = true;
  const { sin, cos, PI, abs } = Math;
  let seed = 547;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const dust = Array.from({length: 430}, () => ({
    x: random() * 2 - 1, y: random() * 2 - 1, z: random(),
    speed: random() * .5 + .2, light: random(), phase: random() * PI * 2
  }));
  const strips = Array.from({length: 270}, (_, i) => ({
    side: i % 4, slot: random() * 2 - 1, z: random() * 16,
    length: random() * 5 + .6, thickness: .001 + .028 * random() ** 3,
    brightness: random(), depth: .9 + random() * .7
  }));
  const leaves = Array.from({length: 29}, () => ({
    x: (random() > .5 ? 1 : -1) * (.3 + random() * 1.8), y: random() * 3 - 1.5,
    z: random() * 15, phase: random() * 6.28, size: .04 + random() * .09
  }));

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.6, 2048 / Math.max(width, height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(width * 1.32, height);
  }
  function polygon(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }

  // Rectangular sections in perspective. The near plane cuts every strip at the
  // camera, so flying forward or backward never flips its projected geometry.
  function corridor(power) {
    const radius = Math.max(width,height);
    const depth = travel * 12;
    const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * .82);
    fog.addColorStop(0,'#fff6d3');
    fog.addColorStop(.09,'#eab778');
    fog.addColorStop(.23,'#65402c');
    fog.addColorStop(.56,'#101418');
    fog.addColorStop(1,'#030608');
    ctx.globalAlpha = power * .97;
    ctx.fillStyle = fog;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);

    ctx.save();
    ctx.rotate((leg % 2 ? -1 : 1) * (.34 - .74 * travel));
    const a = Math.min(1.2,width / height * .7);
    const b = 1.15;
    for (const s of strips) {
      const near = ((s.z + 16 - depth) % 16) - 2;
      const far = near + s.length;
      if (far < .22) continue;
      const f = scale * s.depth / far;
      const n = scale * s.depth / Math.max(.22, near);
      const side = s.side < 2;
      const sign = s.side % 2 ? -1 : 1;
      const x = side ? sign * a : s.slot * a;
      const y = side ? s.slot * b : sign * b;
      const dx = side ? 0 : s.thickness;
      const dy = side ? s.thickness : 0;
      const fade = Math.min(1,(16 - near) / 6);
      ctx.globalAlpha = power * fade * (.38 + .62 * s.brightness);
      const ink = s.brightness < .45 ? '#100e0d' : s.brightness < .82 ? '#d79159' : '#fff2c2';
      polygon([f*x,f*y,n*x,n*y,n*(x+dx),n*(y+dy),f*(x+dx),f*(y+dy)], ink);
    }
    for (let i = 16; i >= 0; i--) {
      const z = (i - depth + 17) % 17;
      if (z < .18) continue;
      const half = scale / z;
      const x = a * half, y = b * half;
      ctx.globalAlpha = power * Math.min(1,(17 - z)/6);
      ctx.strokeStyle = '#241b18';
      ctx.lineWidth = half * .056;
      ctx.strokeRect(-x,-y,2*x,2*y);
      ctx.lineWidth = Math.max(.7,half * .007);
      ctx.strokeStyle = '#ffce87';
      ctx.strokeRect(-x,-y,2*x,2*y);
      ctx.strokeStyle = '#fff4d5';
      ctx.lineWidth = .65;
      ctx.strokeRect(-x*1.04,-y*1.04,2.08*x,2.08*y);
    }
    ctx.restore();
  }

  // Each bent page is made of six strips rotated around two axes.
  function paper(time,power) {
    for (const sheet of leaves) {
      const z = (sheet.z + 15 - 12 * travel) % 15;
      if (z < .28) continue;
      const k = scale / z;
      const angle = sheet.phase + time * .35 + travel * 3;
      const size = k * sheet.size;
      ctx.save();
      ctx.translate(k * sheet.x, k * (sheet.y + sin(angle) * .09));
      ctx.rotate(angle * .41);
      ctx.globalAlpha = power * Math.min(1, 4/z, (15-z) * .5);
      let lastX, lastY;
      for (let j = -3; j <= 3; j++) {
        const u = j / 3;
        const offset = u * u * .29 + .14 * sin(angle * 2 + u * 3);
        const x = size * (u * cos(angle) + offset * sin(angle));
        const y = size * (offset * .5 + u * .09);
        if (j > -3) {
          const shade = 52 + 35 * sin(angle + u * .45);
          polygon([lastX,lastY-size*.65,x,y-size*.65,x,y+size*.65,lastX,lastY+size*.65],
            'hsl(36 61% ' + shade + '%)');
        }
        lastX = x;
        lastY = y;
      }
      ctx.restore();
    }
  }

  function render(now) {
    const time = now * .001;
    const power = sin(PI * travel) ** 2;
    const mobile = width <= height;
    const cx = width * (mobile ? .52 : .69 - .17 * power);
    const cy = height * (mobile ? .34 + .1 * power : .48);
    ctx.clearRect(0,0,width,height);
    ctx.save();
    ctx.translate(cx,cy);
    if (power > .002) {
      corridor(power);
      paper(time,power);
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffcb72';
    ctx.strokeStyle = '#ffd496';
    const count = mobile ? 220 : dust.length;
    for (let i = 0; i < count; i++) {
      const d = dust[i];
      const z = (d.z + 5 - position * 1.15 + time * .004 * d.speed) % 1;
      const k = scale / (.28 + z * 2);
      const x = (d.x + sin(time * .32 + d.phase) * .024) * k;
      const y = (d.y + cos(time * d.speed + d.phase) * .05) * k;
      if (x < -cx || x > width-cx || y < -cy || y > height-cy) continue;
      const glow = (.5 + .45 * sin(time * 1.4 + d.phase)) * sin(PI * z);
      const r = .5 + d.light ** 3 * (mobile ? 1.1 : 1.65);
      ctx.globalAlpha = glow * (.6 + .35 * power);
      if (power > .02) {
        ctx.beginPath();
        ctx.lineWidth = r * .64;
        ctx.moveTo(x,y);
        ctx.lineTo(x + x * .15 * power,y + y * .15 * power);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x,y,r,0,PI*2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function tick(now) {
    frame = null;
    if (paused || !inView || document.hidden) return;
    if (now - lastTick >= 33) {
      render(now);
      lastTick = now;
    }
    start();
  }
  function start() {
    if (!frame && !paused && inView && !document.hidden) frame = requestAnimationFrame(tick);
  }
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    start();
  });
  observer.observe(canvas);
  document.addEventListener('visibilitychange', start);
  function seek(index,t,progress,still) {
    leg = index;
    travel = t;
    position = progress;
    paused = still;
    if (still) ctx.clearRect(0,0,width,height);
    else if (inView) {
      lastTick = performance.now();
      render(lastTick);
      start();
    }
  }
  return { resize, seek };
};
