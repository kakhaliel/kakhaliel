// What each knight skill is, for the HUD icons and the details panel shown on a long press.
import { PLAYER } from './config.js';

export const METER = 40; // ground px in one metre, for the numbers players read

// icon: column in assets/skill-icons.webp (row 0 round, row 1 framed)
export const SKILL_INFO = {
  attack: {
    icon: 0, name: 'ضربة السيف', kind: 'ضربة عادية', tree: 'شجرة السيف',
    desc: 'ضربة سريعة بالسيف قدّام الفارس. لو فضلت دايس عليها بيكمّل ضرب لوحده.',
    mult: PLAYER.attackMult, range: PLAYER.attackRange, cd: PLAYER.attackCd,
    extra: ['تزق العدو لورا خطوة صغيرة'],
  },
  spin: {
    icon: 1, name: 'دوامة الرمال', kind: 'مهارة نشطة', tree: 'شجرة السيف',
    desc: 'الفارس يلف بسيفه لفة كاملة ويضرب كل اللي حواليه مرة واحدة.',
    mult: PLAYER.spinMult, range: PLAYER.spinRange, cd: PLAYER.spinCd, area: true,
    extra: ['تضرب كل الأعداء حوالين الفارس', 'تزقهم بعيد عنه'],
  },
  dash: {
    icon: 2, name: 'طعنة الصقر', kind: 'مهارة نشطة', tree: 'شجرة الحركة',
    desc: 'اندفاعة لقدّام والسيف ممدود، بتعدّي من وسط الأعداء وتضرب كل اللي في السكة.',
    mult: PLAYER.dashMult, range: PLAYER.dashDist, cd: PLAYER.dashCd, rangeLabel: 'مسافة الاندفاع',
    extra: ['مفيش ضرر بيوصلك وانت بتندفع', 'تضرب كل عدو في الطريق مرة'],
  },
  slam: {
    icon: 3, name: 'ضربة الأرض', kind: 'مهارة نشطة', tree: 'شجرة السيف',
    desc: 'الفارس ينط وينزل بالسيف في الأرض، والرمل يتشقق ويطيّر كل اللي حواليه.',
    mult: PLAYER.slamMult, range: PLAYER.slamRange, cd: PLAYER.slamCd, area: true,
    extra: ['أقوى ضربة عند الفارس', 'تزق الأعداء بعيد جداً'],
  },
  shield: {
    icon: 4, name: 'درع الشمس', kind: 'مهارة دفاع', tree: 'شجرة الدرع',
    desc: 'قبة من نور الشمس بتغطي الفارس كله وبتمتص جزء كبير من أي ضربة.',
    cd: PLAYER.shieldCd, time: PLAYER.shieldTime,
    extra: ['يقلل الضرر اللي بيوصلك ' + Math.round(PLAYER.shieldCut * 100) + '%'],
  },
  potion: {
    icon: 5, name: 'جرعة الحياة', kind: 'مستهلك', tree: 'الحقيبة',
    desc: 'زجاجة دوا أحمر بترجّع جزء كبير من صحتك على طول.',
    cd: PLAYER.potionCd,
    extra: ['ترجّع ' + Math.round(PLAYER.potionHeal * 100) + '% من الصحة'],
  },
};

const sec = (s) => (Number.isInteger(s) ? s : s.toFixed(2).replace(/0$/, '')) + ' ثانية';

// The stat lines of the panel, worked out for the player's level now.
export function skillLines(id, player) {
  const s = SKILL_INFO[id], out = [];
  if (s.mult) {
    const lvl = 1 + (player.level - 1) * 0.12;
    const lo = Math.round(PLAYER.dmgMin * lvl * s.mult), hi = Math.round(PLAYER.dmgMax * lvl * s.mult);
    out.push(['الضرر', lo + ' – ' + hi + '  (' + Math.round(s.mult * 100) + '% من ضرر السلاح)']);
    out.push(['الضربة الحرجة', Math.round(PLAYER.critChance * 100) + '% فرصة · ×' + PLAYER.critMult]);
  }
  if (id === 'potion') out.push(['العلاج', '+' + Math.round(player.maxHp * PLAYER.potionHeal) + ' صحة']);
  if (s.range) out.push([s.rangeLabel || (s.area ? 'نطاق الضربة' : 'المدى'), (s.range / METER).toFixed(1) + ' متر' + (s.area ? ' حوالين الفارس' : '')]);
  if (s.time) out.push(['المدة', sec(s.time)]);
  out.push(['وقت التبريد', sec(s.cd)]);
  if (id === 'potion') out.push(['معاك', player.potions + ' جرعة']);
  return out;
}
