// What each knight skill is, for the HUD icons and the details panel shown on a long press.
import { PLAYER } from './config.js?v=3';

export const METER = 40; // ground px in one metre, for the numbers players read

// icon: column in assets/skill-icons.webp (row 0 round, row 1 framed)
export const SKILL_INFO = {
  attack: {
    icon: 0, name: 'ضربة السيف', kind: 'هجوم أساسي', tree: 'شجرة السيف',
    desc: 'ضربةٌ خاطفة بنصلٍ صقلته رياح الصحراء، تشقّ ما يقف أمام الفارس. أبقِ يدك عليها يتوالَ الضرب.',
    mult: PLAYER.attackMult, range: PLAYER.attackRange, cd: PLAYER.attackCd,
    extra: ['تدفع الخصم خطوةً إلى الوراء'],
  },
  spin: {
    icon: 1, name: 'دوامة الرمال', kind: 'مهارة نشطة', tree: 'شجرة السيف',
    desc: 'يدور الفارس بسيفه دورةً كاملة فتهبّ حوله عاصفةٌ من رمال إرَم، تمزّق كل من اقترب منه.',
    mult: PLAYER.spinMult, range: PLAYER.spinRange, cd: PLAYER.spinCd, area: true,
    extra: ['تصيب جميع الأعداء من حوله', 'تقذفهم بعيدًا عنه'],
  },
  dash: {
    icon: 2, name: 'طعنة الصقر', kind: 'مهارة نشطة', tree: 'شجرة الحركة',
    desc: 'ينقضّ الفارس انقضاض الصقر والنصل ممدودٌ أمامه، يخترق صفوف الأعداء ويطعن كل من اعترض طريقه.',
    mult: PLAYER.dashMult, range: PLAYER.dashDist, cd: PLAYER.dashCd, rangeLabel: 'مسافة الانقضاض',
    extra: ['لا يمسّه أذى أثناء الانقضاض', 'تصيب كل عدوٍّ في طريقها مرةً واحدة'],
  },
  slam: {
    icon: 3, name: 'ضربة الأرض', kind: 'مهارة نشطة', tree: 'شجرة السيف',
    desc: 'يغرس الفارس سيفه في قلب الأرض، فتتصدّع الرمال وتنبعث من شقوقها نارٌ قديمة تبعثر أعداءه.',
    mult: PLAYER.slamMult, range: PLAYER.slamRange, cd: PLAYER.slamCd, area: true,
    extra: ['أعظم ضربات الفارس', 'تقذف الأعداء بعيدًا'],
  },
  shield: {
    icon: 4, name: 'درع الشمس', kind: 'مهارة دفاع', tree: 'شجرة الدرع',
    desc: 'يرفع الفارس درعه نحو السماء فتتنزّل عليه قبّةٌ من نور الشمس، تحيط به وتردّ عنه بأس الضربات.',
    cd: PLAYER.shieldCd, time: PLAYER.shieldTime,
    extra: ['تُقلّل الضرر الواقع عليه بنسبة ' + Math.round(PLAYER.shieldCut * 100) + '%'],
  },
  potion: {
    icon: 5, name: 'جرعة الحياة', kind: 'مستهلك', tree: 'الحقيبة',
    desc: 'إكسيرٌ قرمزي مُقطَّر من زهور واحات إرَم، يُعيد إلى الجسد قوّته في الحال.',
    cd: PLAYER.potionCd,
    extra: ['يستعيد ' + Math.round(PLAYER.potionHeal * 100) + '% من الحياة'],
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
    out.push(['الضربة القاضية', Math.round(PLAYER.critChance * 100) + '% احتمال · ×' + PLAYER.critMult]);
  }
  if (id === 'potion') out.push(['الشفاء', '+' + Math.round(player.maxHp * PLAYER.potionHeal) + ' حياة']);
  if (s.range) out.push([s.rangeLabel || (s.area ? 'نطاق الضربة' : 'المدى'), (s.range / METER).toFixed(1) + ' متر' + (s.area ? ' حول الفارس' : '')]);
  if (s.time) out.push(['المدة', sec(s.time)]);
  out.push(['زمن التجدّد', sec(s.cd)]);
  if (id === 'potion') out.push(['في الحقيبة', player.potions + ' جرعات']);
  return out;
}
