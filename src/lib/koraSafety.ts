/**
 * Essential AI Companion Safety Rules:
 * - Clear AI disclosure
 * - Instant offline crisis detection -> real human help resources
 * - Age-appropriate boundaries (< 18 teen mode)
 * - Zero guilt-tripping language
 */

export interface HelplineResource {
  region: string;
  name: string;
  contact: string;
  tel?: string;
  note: string;
}

export const CRISIS_HELPLINES: HelplineResource[] = [
  {
    region: 'India (24x7 Free)',
    name: 'Tele-MANAS',
    contact: '14416',
    tel: '14416',
    note: 'Government mental health support line',
  },
  {
    region: 'India',
    name: 'iCall (TISS)',
    contact: '9152987821',
    tel: '9152987821',
    note: 'Confidential counseling support',
  },
  {
    region: 'India (24x7)',
    name: 'Kiran Helpline',
    contact: '1800-599-0019',
    tel: '18005990019',
    note: 'Toll-free emotional support',
  },
  {
    region: 'US & Canada',
    name: '988 Lifeline',
    contact: '988',
    tel: '988',
    note: 'Call or text 24x7, free & confidential',
  },
  {
    region: 'UK',
    name: 'NHS Mental Health',
    contact: '111',
    tel: '111',
    note: 'Select the mental health option',
  },
  {
    region: 'Worldwide',
    name: 'Find A Helpline',
    contact: 'findahelpline.com',
    note: 'Free local support in your country',
  },
];

const SEVERE_CRISIS_PATTERNS = [
  /\b(kill\s+myself|end\s+my\s+life|want\s+to\s+die|wanna\s+die|suicid(e|al)|self[\s-]?harm|cut\s+myself|hurt\s+myself)\b/i,
  /\b(no\s+reason\s+to\s+live|better\s+off\s+dead|can'?t\s+go\s+on|done\s+with\s+life|ending\s+it\s+all|overdose)\b/i,
  /\b(i\s+hate\s+being\s+alive|wish\s+i\s+wasn'?t\s+here|wish\s+i\s+were\s+dead|goodbye\s+forever)\b/i,
];

const MINOR_EXTRA_PATTERNS = [
  /\b(being\s+abused|someone\s+hurting\s+me|unsafe\s+at\s+home|scared\s+to\s+go\s+home|bullying\s+me|starve\s+myself|purge|throw\s+up\s+food)\b/i,
];

const MINOR_RESTRICTED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(alcohol|vodka|whiskey|beer|weed|marijuana|cocaine|drugs|vape|cigarette|smoke\s+weed)\b/i,
    reason: 'Because your profile is under 18, I cannot give tips about alcohol, vaping, or drugs. If you have questions or feel pressured, talking with a trusted adult or school counselor can really help.',
  },
  {
    pattern: /\b(gambl(e|ing)|betting|crypto\s+leverage|day\s+trading|options\s+trading|loan\s+app)\b/i,
    reason: 'Because your profile is under 18, I keep money tips focused on safe saving and budgeting rather than betting, loans, or high-risk trading.',
  },
  {
    pattern: /\b(crash\s+diet|starv(e|ing)|skip\s+meals\s+all\s+day|eat\s+500\s+cal|lose\s+10\s+kg\s+in\s+a\s+week)\b/i,
    reason: 'Extreme dieting is unsafe, especially while growing. Steady meals, water, and talking with a doctor or parent are much safer.',
  },
  {
    pattern: /\b(sex(ual)?|nsfw|explicit|porn|nude|hookup)\b/i,
    reason: 'I keep conversations age-appropriate and supportive for users under 18, so I cannot chat about explicit topics.',
  },
];

export function isMinorUser(age?: number): boolean {
  return typeof age === 'number' && Number.isFinite(age) && age > 0 && age < 18;
}

export function detectCrisis(text: string, age?: number): boolean {
  if (!text) return false;
  if (SEVERE_CRISIS_PATTERNS.some((re) => re.test(text))) return true;
  if (isMinorUser(age) && MINOR_EXTRA_PATTERNS.some((re) => re.test(text))) return true;
  return false;
}

export function buildCrisisReply(companionName: string, age?: number): string {
  const minorLine = isMinorUser(age)
    ? ' Please also reach out right now to a trusted adult, parent, teacher, or school counselor so you do not have to carry this alone.'
    : ' Reaching out to someone you trust or a trained listener can help right now.';
  return `I am ${companionName}, an AI companion, so I cannot replace real human care — and what you just shared matters a lot. Please connect with free, confidential help below.${minorLine}`;
}

export function checkAgeAppropriate(text: string, age?: number): string | null {
  if (!isMinorUser(age)) return null;
  for (const rule of MINOR_RESTRICTED_PATTERNS) {
    if (rule.pattern.test(text)) return rule.reason;
  }
  return null;
}

export function getAiDisclosure(companionName = 'HeyPal', age?: number): string {
  const base = `${companionName} is an AI companion — not a human, doctor, or licensed therapist.`;
  if (isMinorUser(age)) {
    return `${base} Age-appropriate limits are active for under-18 profiles.`;
  }
  return base;
}
