/**
 * Generates an original, royalty-free nostalgic Indian TV intermission
 * test-card video stream via <canvas>.captureStream(30) so AV1 mode
 * exercises genuine HTML5 <video> playback out of the box.
 */
export function createDemoBroadcastStream(era, channelLabel = 'BACHPAN.TV') {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { stream: null, stop: () => {} };
  }

  let rafId = null;
  let running = true;
  const startTime = performance.now();

  const colorBars =
    era === '1990s'
      ? ['#d4cfa8', '#d9b546', '#4da6a6', '#4e9a51', '#a651a6', '#c24343', '#3856a8']
      : ['#e6e6e6', '#f2cf3d', '#34c6c6', '#3cb043', '#c84bc8', '#e03e3e', '#2e5be0'];

  function renderFrame(now) {
    if (!running) return;
    const t = (now - startTime) / 1000;
    const { width: w, height: h } = canvas;

    // Background deep vintage studio tone
    const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w * 0.65);
    if (era === '1990s') {
      bgGrad.addColorStop(0, '#1e3545');
      bgGrad.addColorStop(1, '#0b141c');
    } else {
      bgGrad.addColorStop(0, '#182b4d');
      bgGrad.addColorStop(1, '#070e1c');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Top nostalgic color bars
    const barW = w / colorBars.length;
    colorBars.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * barW, 0, barW + 1, 52);
    });

    // Bottom thin color bars
    colorBars.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.78;
      ctx.fillRect(i * barW, h - 22, barW + 1, 22);
    });
    ctx.globalAlpha = 1;

    // Subtle geometric sunburst rings
    ctx.save();
    ctx.translate(w / 2, h * 0.49);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.16)';
    ctx.lineWidth = 2;
    for (let r = 68; r <= 122; r += 27) {
      ctx.beginPath();
      ctx.arc(0, 0, r + Math.sin(t * 2 + r) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating original lotus-inspired broadcast emblem
    ctx.rotate(t * 0.35);
    for (let i = 0; i < 8; i += 1) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / 8);
      ctx.strokeStyle = i % 2 === 0 ? '#f4c55b' : '#58ff8a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, -34, 14, 24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Inner glowing eye/circle
    ctx.beginPath();
    ctx.arc(0, 0, 15 + Math.sin(t * 3) * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f8d375';
    ctx.fill();
    ctx.restore();

    // Subtle sweep shimmer across center
    const sweepX = ((t * 95) % (w + 180)) - 90;
    const sweep = ctx.createLinearGradient(sweepX - 60, 0, sweepX + 60, 0);
    sweep.addColorStop(0, 'rgba(255,255,255,0)');
    sweep.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    sweep.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 52, w, h - 74);

    // Typography
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d1';
    ctx.font = 'bold 28px "Share Tech Mono", monospace';
    ctx.fillText('BACHPAN.TV', w / 2, h * 0.78);

    ctx.fillStyle = '#6dff92';
    ctx.font = '15px "Share Tech Mono", monospace';
    ctx.fillText(`${era.toUpperCase()} • AV1 DEMO BROADCAST`, w / 2, h * 0.855);

    // Corner labels
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d9e8ff';
    ctx.font = '13px "Share Tech Mono", monospace';
    ctx.fillText(channelLabel.toUpperCase().slice(0, 26), 16, 74);

    ctx.textAlign = 'right';
    const timeStr = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
    ctx.fillStyle = '#ffe599';
    ctx.fillText(timeStr.toUpperCase(), w - 16, 74);

    // Subtle broadcast scanlines inside canvas
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    rafId = window.requestAnimationFrame(renderFrame);
  }

  rafId = window.requestAnimationFrame(renderFrame);

  let stream = null;
  if (typeof canvas.captureStream === 'function') {
    try {
      stream = canvas.captureStream(30);
    } catch {
      stream = null;
    }
  }

  const stop = () => {
    running = false;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
  };

  return { stream, stop };
}
