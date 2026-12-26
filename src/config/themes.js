/**
 * 高定低饱和主题预设与画质档位配置
 * 每一套主题均经过 HDR 色调映射调光，呈现柔雾奶油、香槟珠光与清透星芒质感，杜绝刺眼高饱和配色。
 */

export const THEMES = {
  linabellRose: {
    id: 'linabellRose',
    name: '柔雾贝儿粉金',
    swatch: 'linear-gradient(135deg, #f6dfd0 0%, #eab7c8 65%, #b9e4f0 100%)',
    accent: '#f3d5b5',
    accentSoft: 'rgba(243, 213, 181, 0.24)',
    palette: [
      [2.45, 2.02, 1.38], // 0: 香槟暖金主光
      [2.28, 1.48, 1.78], // 1: 奶油柔雾樱花粉
      [3.15, 2.95, 2.98], // 2: 珍珠奶白高光
      [1.52, 0.92, 1.24], // 3: 干枯玫瑰内体积
      [2.10, 2.95, 3.35], // 4: 冰蓝眼眸晶芒点缀
    ],
    starBody: [3.40, 2.48, 1.45],
    starCore: [9.4, 8.8, 7.6],
    skyBase: [0.006, 0.004, 0.009],
    skyGlow: [0.017, 0.009, 0.014],
    floorHaze: [0.036, 0.020, 0.024],
    auroraA: [0.058, 0.030, 0.044], // 柔雾樱花粉极光
    auroraB: [0.026, 0.048, 0.062], // 贝儿冰蓝丝光
    ribbonColor: [2.88, 2.32, 2.48],
    textColor: '#faf0f4',
    textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 10px rgba(246, 206, 222, 0.72), 0 0 24px rgba(243, 212, 168, 0.42)',
    sparkColors: [
      [3.7, 3.0, 2.0],
      [3.5, 2.4, 2.9],
      [2.6, 3.6, 4.0],
    ],
  },
  stellalouMist: {
    id: 'stellalouMist',
    name: '星黛暮紫',
    swatch: 'linear-gradient(135deg, #d7c7f5 0%, #e5b8d9 65%, #f5e2c8 100%)',
    accent: '#dfd0ff',
    accentSoft: 'rgba(223, 208, 255, 0.24)',
    palette: [
      [1.98, 1.66, 2.68], // 0: 烟灰丁香紫
      [2.22, 1.56, 2.32], // 1: 柔光藕荷粉紫
      [3.08, 2.94, 3.32], // 2: 月光珍珠白
      [1.12, 0.88, 1.82], // 3: 深空暮紫
      [3.25, 2.75, 2.05], // 4: 晨露香槟星芒
    ],
    starBody: [2.95, 2.42, 3.45],
    starCore: [9.2, 8.9, 10.0],
    skyBase: [0.005, 0.004, 0.011],
    skyGlow: [0.013, 0.009, 0.023],
    floorHaze: [0.025, 0.018, 0.038],
    auroraA: [0.044, 0.032, 0.072], // 暮紫丝绸极光
    auroraB: [0.060, 0.044, 0.056], // 藕荷暖粉极光
    ribbonColor: [2.58, 2.22, 3.02],
    textColor: '#f5f0ff',
    textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 10px rgba(215, 194, 255, 0.72), 0 0 22px rgba(176, 145, 240, 0.42)',
    sparkColors: [
      [3.1, 2.6, 4.1],
      [3.6, 2.5, 3.4],
      [4.0, 3.6, 2.9],
    ],
  },
  ginkgoGold: {
    id: 'ginkgoGold',
    name: '琥珀暖金',
    swatch: 'linear-gradient(135deg, #f5dba0 0%, #c8b89d 60%, #7da089 100%)',
    accent: '#f4d99b',
    accentSoft: 'rgba(244, 217, 155, 0.24)',
    palette: [
      [2.68, 2.14, 1.16], // 0: 温润香槟琥珀金
      [1.48, 1.95, 1.44], // 1: 莫兰迪鼠尾草松雾
      [3.18, 2.98, 2.52], // 2: 奶油暖白丝带
      [0.72, 1.18, 0.88], // 3: 深苔夜松
      [3.65, 2.58, 1.42], // 4: 流金蜜糖星芒
    ],
    starBody: [3.55, 2.52, 1.08],
    starCore: [9.6, 9.0, 7.1],
    skyBase: [0.004, 0.006, 0.005],
    skyGlow: [0.011, 0.015, 0.010],
    floorHaze: [0.030, 0.025, 0.013],
    auroraA: [0.056, 0.044, 0.020], // 香槟暖金极光
    auroraB: [0.022, 0.048, 0.036], // 鼠尾草松雾极光
    ribbonColor: [3.02, 2.58, 1.76],
    textColor: '#fbf3e2',
    textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 10px rgba(244, 217, 155, 0.72), 0 0 22px rgba(215, 160, 82, 0.42)',
    sparkColors: [
      [3.9, 3.1, 1.5],
      [2.3, 3.1, 2.3],
      [4.1, 3.7, 2.9],
    ],
  },
  auroraMist: {
    id: 'auroraMist',
    name: '江夜极光蓝',
    swatch: 'linear-gradient(135deg, #c2ecff 0%, #8eb8e5 65%, #f5dfb8 100%)',
    accent: '#bce8ff',
    accentSoft: 'rgba(188, 232, 255, 0.24)',
    palette: [
      [1.55, 2.25, 2.82], // 0: 雾感冰晶蓝
      [1.32, 2.28, 2.22], // 1: 柔雾海盐青
      [2.92, 3.12, 3.38], // 2: 霜雪珍珠白
      [0.76, 1.24, 1.96], // 3: 午夜江蓝
      [3.35, 2.72, 1.75], // 4: 江岸暖灯金芒
    ],
    starBody: [2.15, 2.92, 3.65],
    starCore: [8.8, 9.5, 10.1],
    skyBase: [0.003, 0.006, 0.012],
    skyGlow: [0.008, 0.016, 0.025],
    floorHaze: [0.014, 0.026, 0.042],
    auroraA: [0.022, 0.056, 0.072], // 冰晶极光蓝
    auroraB: [0.024, 0.060, 0.054], // 海盐青光
    ribbonColor: [2.18, 2.88, 3.32],
    textColor: '#ebf7ff',
    textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 10px rgba(182, 232, 255, 0.72), 0 0 22px rgba(120, 178, 240, 0.42)',
    sparkColors: [
      [2.2, 3.4, 4.1],
      [3.7, 3.1, 2.1],
      [3.9, 4.1, 4.4],
    ],
  },
};

export const THEME_ORDER = ['linabellRose', 'stellalouMist', 'ginkgoGold', 'auroraMist'];

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: '流畅',
    scaleDesktop: 0.16,
    scaleMobile: 0.12,
    maxDpr: 1.0,
    maxDim: 1280,
    sizeBoost: 1.24,
  },
  medium: {
    id: 'medium',
    label: '标准',
    scaleDesktop: 0.30,
    scaleMobile: 0.20,
    maxDpr: 1.25,
    maxDim: 1600,
    sizeBoost: 1.14,
  },
  high: {
    id: 'high',
    label: '精细',
    scaleDesktop: 0.56,
    scaleMobile: 0.35,
    maxDpr: 1.5,
    maxDim: 1920,
    sizeBoost: 1.04,
  },
};
