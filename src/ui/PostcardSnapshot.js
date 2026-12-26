import { GIFT_CONFIG, daysTogetherCount } from '../config/gift.js';

/**
 * 零依赖高清「星河留念」明信片生成器：
 * - 合成当前 WebGL 星河画布（含可选烟花粒子画布），完全剥离页面按钮；
 * - 底部叠加精致香槟金电影底边与「For 星落 · Since 2024.12.25 · DAY N」铭文；
 * - 电脑端直接下载 PNG 并可预览，手机/微信/iOS 端展示长按保存弹窗。
 */
export function renderKeepsakePostcard({
  sceneCanvas,
  finaleCanvas = null,
  gift = GIFT_CONFIG,
  themeAccent = '#f3d5b5',
}) {
  const srcW = sceneCanvas?.width || 1280;
  const srcH = sceneCanvas?.height || 800;
  const pad = Math.round(Math.min(srcW, srcH) * 0.028);
  const footerH = Math.max(76, Math.round(srcH * 0.115));

  const out = document.createElement('canvas');
  out.width = srcW + pad * 2;
  out.height = srcH + pad + footerH;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  // 深空丝绒底色
  const bg = ctx.createLinearGradient(0, 0, 0, out.height);
  bg.addColorStop(0, '#0d0815');
  bg.addColorStop(1, '#08050d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, out.width, out.height);

  // 绘制纯净 3D 星河场景 + 当前活跃烟花层
  ctx.drawImage(sceneCanvas, pad, pad, srcW, srcH);
  if (finaleCanvas && !finaleCanvas.hidden && finaleCanvas.width > 0 && finaleCanvas.height > 0) {
    ctx.drawImage(finaleCanvas, pad, pad, srcW, srcH);
  }

  // 精致香槟金细线画框
  ctx.strokeStyle = 'rgba(243, 213, 181, 0.36)';
  ctx.lineWidth = Math.max(1.5, Math.round(out.width * 0.0014));
  ctx.strokeRect(pad + 0.5, pad + 0.5, srcW - 1, srcH - 1);

  // 底部电影铭文区
  const footerTop = pad + srcH;
  const days = daysTogetherCount(gift.sinceDate);
  const dayLabel = days ? `DAY ${days}` : '';
  const compact = srcW < srcH;

  ctx.textBaseline = 'middle';
  const titleSize = Math.round(Math.max(22, Math.min(44, footerH * (compact ? 0.34 : 0.42))));
  const metaSize = Math.round(Math.max(11, Math.min(18, footerH * (compact ? 0.16 : 0.18))));

  if (compact) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#faf0f4';
    ctx.shadowColor = 'rgba(243, 213, 181, 0.42)';
    ctx.shadowBlur = 10;
    ctx.font = `400 ${titleSize}px "Great Vibes", "Long Cang", "STKaiti", Georgia, serif`;
    ctx.fillText(
      `${gift.greeting || 'Merry Christmas'} · For ${gift.recipientName || '星落'}`,
      out.width * 0.5,
      footerTop + footerH * 0.37
    );
    ctx.shadowBlur = 0;

    ctx.fillStyle = themeAccent;
    ctx.globalAlpha = 0.82;
    ctx.font = `400 ${metaSize}px Georgia, "Songti SC", serif`;
    const meta = [
      gift.sinceDate ? `SINCE ${gift.sinceDate}` : '',
      dayLabel,
      `${gift.senderName || '予你'} × ${gift.recipientName || '星落'}`,
    ].filter(Boolean).join('  ·  ');
    ctx.fillText(meta, out.width * 0.5, footerTop + footerH * 0.72);
    ctx.globalAlpha = 1;
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#faf0f4';
    ctx.shadowColor = 'rgba(243, 213, 181, 0.42)';
    ctx.shadowBlur = 10;
    ctx.font = `400 ${titleSize}px "Great Vibes", "Long Cang", "STKaiti", Georgia, serif`;
    ctx.fillText(
      `${gift.greeting || 'Merry Christmas'}  ·  For ${gift.recipientName || '星落'}`,
      pad + 6,
      footerTop + footerH * 0.50
    );
    ctx.shadowBlur = 0;

    ctx.textAlign = 'right';
    ctx.fillStyle = themeAccent;
    ctx.globalAlpha = 0.82;
    ctx.font = `400 ${metaSize}px Georgia, "Songti SC", serif`;
    const meta = [
      gift.sinceDate ? `SINCE ${gift.sinceDate}` : '',
      dayLabel,
      `${gift.senderName || '予你'} × ${gift.recipientName || '星落'}`,
    ].filter(Boolean).join('  ·  ');
    ctx.fillText(meta, out.width - pad - 6, footerTop + footerH * 0.52);
    ctx.globalAlpha = 1;
  }

  return out.toDataURL('image/png');
}

export function triggerPostcardDownload(dataUrl, filename = 'Winter-Galaxy-Postcard.png') {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
