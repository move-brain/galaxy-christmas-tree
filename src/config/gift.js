/**
 * 专属礼物模板内置配置（DIY 只需修改本文件与 public/photos/01.webp ~ 20.webp）
 * 标题、主题、开场电影序幕、冬日情书、烟花文字和 20 张回忆照片都在这里集中维护。
 */
export const GIFT_CONFIG = {
  /** 浏览器标签页标题 */
  pageTitle: 'For 星落 · 冬日星河放映',

  /** 右下角署名角标 */
  brandMark: '✧ Since 2024.12.25 · 予你 × 星落 ✧',

  /** 默认主题：linabellRose（柔雾粉金）| stellalouMist（星黛暮紫）| ginkgoGold（琥珀暖金）| auroraMist（江夜极光蓝） */
  defaultTheme: 'linabellRose',

  /** 纪念日期（格式 YYYY.MM.DD，用于电影片头与实时相伴天数） */
  sinceDate: '2024.12.25',

  /** 收礼人姓名与落款署名（贯穿开场片头、情书、烟花、留念明信片等全站细节） */
  recipientName: '星落',
  senderName: '予你',

  /** 电影特别篇开场序幕配置 */
  curtain: {
    eyebrow: 'SINCE 2024.12.25 · WINTER SPECIAL',
    title: 'For 星落',
    hint: '轻触星光，点亮属于你的冬日星河',
  },

  /** 点击序幕后浮现的电影级开场片头字幕 */
  prelude: {
    eyebrow: 'SINCE 2024.12.25',
    line: '这一场冬日星河，只为星落点亮',
  },

  /** 左上角/顶部艺术字主标题与下方专属副铭文 */
  greeting: 'Merry Christmas',
  greetingSub: 'FOR XING LUO · 星落',

  /**
   * 开场结束后逐字浮现的冬日情书与烟花文字
   * DIY 提示：直接把下面的 lines 与 fireworkText 改成你想对 TA 说的话即可
   */
  blessing: {
    to: 'TO: 亲爱的星落',
    lines: [
      '圣诞快乐，愿冬日与星光都偏爱你。',
      '从 2024.12.25 相遇的那一刻起，',
      '往后的每一个季节都有了浪漫的注脚。',
      '愿这片星河替我陪你走过长夜，',
      '所有温柔、热烈与好运，都奔你而来。',
      '—— 予你',
    ],
    /** 烟花文字上方的署名 */
    sender: '予你 致 星落',
    /** 烟花绽放时的粒子文字 */
    fireworkText: '星落 圣诞快乐',
  },

  /** 树顶星 3 连点触发隐藏流星雨时的温柔提示 */
  easterEggToast: '✦ 捕捉到隐藏流星雨 · 许个愿吧，星落 ✦',

  /** 首次点亮「星河之心」时的温柔提示模板（{days} 自动替换为实时相伴天数） */
  heartToastTemplate: '✦ 致星落 · 相伴的第 {days} 天，依然只偏爱你 ✦',

  /** 第五幕散开为集体回忆星海时的交棒温柔提示 */
  scatterHandoffToast: '✦ 20 张回忆已点亮星河 · 轻点任意照片可高清放大浏览 ✦',

  /** 开场祝福文字淡出后，是否自动衔接烟花文字秀与照片烟花 */
  autoPlayOpeningFinale: true,

  /** 五幕电影级剧目节奏参数（毫秒） */
  choreography: {
    treeBreathMs: 1800,
    letterCharMs: 52,
    letterLinePauseMs: 220,
    letterHoldMs: 2600,
    letterFadeMs: 2000,
    heartShowcaseMs: 6000,
    ambientMinMs: 18000,
    ambientMaxMs: 25000,
  },

  /**
   * 20 张集体回忆内置照片（默认使用 20 张冬日星河主题插画占位，替换为你的合照即可）
   * - cropX / cropY（0~1）用于控制星云 3D 圆形徽章裁剪焦点（例如人像靠上可设 cropY: 0.22）
   * - 点击任意圆形徽章会以原比例无裁切的高清香槟金水晶浮框展开浏览
   */
  photos: [
    { id: 'photo-01', url: './photos/01.webp', cropX: 0.50, cropY: 0.45 },
    { id: 'photo-02', url: './photos/02.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-03', url: './photos/03.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-04', url: './photos/04.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-05', url: './photos/05.webp', cropX: 0.50, cropY: 0.46 },
    { id: 'photo-06', url: './photos/06.webp', cropX: 0.50, cropY: 0.46 },
    { id: 'photo-07', url: './photos/07.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-08', url: './photos/08.webp', cropX: 0.50, cropY: 0.52 },
    { id: 'photo-09', url: './photos/09.webp', cropX: 0.50, cropY: 0.46 },
    { id: 'photo-10', url: './photos/10.webp', cropX: 0.50, cropY: 0.50 },
    { id: 'photo-11', url: './photos/11.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-12', url: './photos/12.webp', cropX: 0.50, cropY: 0.50 },
    { id: 'photo-13', url: './photos/13.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-14', url: './photos/14.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-15', url: './photos/15.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-16', url: './photos/16.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-17', url: './photos/17.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-18', url: './photos/18.webp', cropX: 0.50, cropY: 0.48 },
    { id: 'photo-19', url: './photos/19.webp', cropX: 0.50, cropY: 0.46 },
    { id: 'photo-20', url: './photos/20.webp', cropX: 0.50, cropY: 0.52 },
  ],
};

/** 计算从 sinceDate 到今天的“相伴第 N 天” */
export function daysTogetherCount(sinceDate = GIFT_CONFIG.sinceDate, now = new Date()) {
  const match = String(sinceDate || '').match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/);
  if (!match) return null;
  const start = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.floor((today - start) / 86_400_000) + 1;
  return days > 0 ? days : null;
}
