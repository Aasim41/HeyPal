import { learnedCategorizer, normalizeOverrideKey } from '@/lib/learnedCategorizer';
import { db } from '@/lib/db';

export const CATEGORIES: string[] = [
  'Chai & Snacks',
  'Food & Dining',
  'Entertainment',
  'Shopping',
  'Transport',
  'Utilities',
  'Housing',
  'Health & Fitness',
  'Savings',
  'Miscellaneous',
];

export interface CategorizeContext {
  amount?: number;
  knownMerchantCategories?: Map<string, string>;
  subscriptionMerchants?: Set<string>;
}

const EXACT_LOOKUP = new Map<string, string>([
  // Chai, Coffee & Snacks
  ['Chai Point', 'Chai & Snacks'], ['Chaayos', 'Chai & Snacks'], ['Tea Post', 'Chai & Snacks'], ['Chai Sutta Bar', 'Chai & Snacks'],
  ['Starbucks', 'Chai & Snacks'], ['Starbucks Coffee', 'Chai & Snacks'], ['Blue Tokai', 'Chai & Snacks'],
  ['Blue Tokai Coffee', 'Chai & Snacks'], ['Third Wave Coffee', 'Chai & Snacks'], ['Cafe Coffee Day', 'Chai & Snacks'],
  ['CCD', 'Chai & Snacks'], ['Barista', 'Chai & Snacks'], ['Dunkin', 'Chai & Snacks'], ['Baskin Robbins', 'Chai & Snacks'],
  ['Krispy Kreme', 'Chai & Snacks'], ['Monginis', 'Chai & Snacks'],

  // Food & Dining
  ['Zomato', 'Food & Dining'], ['Swiggy', 'Food & Dining'], ['McDonalds', 'Food & Dining'], ['Dominos', 'Food & Dining'],
  ['Pizza Hut', 'Food & Dining'], ['KFC', 'Food & Dining'], ['Subway', 'Food & Dining'],
  ['Burger King', 'Food & Dining'], ['Haldirams', 'Food & Dining'], ['Barbeque Nation', 'Food & Dining'],
  ['Blinkit', 'Food & Dining'], ['Zepto', 'Food & Dining'], ['BigBasket', 'Food & Dining'], ['EatSure', 'Food & Dining'],
  ['Behrouz Biryani', 'Food & Dining'], ['Faasos', 'Food & Dining'], ['Amul', 'Food & Dining'], ['Mother Dairy', 'Food & Dining'],
  ['Instamart', 'Food & Dining'], ['Swiggy Instamart', 'Food & Dining'],

  // Entertainment
  ['Netflix', 'Entertainment'], ['Spotify', 'Entertainment'], ['Amazon Prime', 'Entertainment'], ['Hotstar', 'Entertainment'],
  ['Disney+ Hotstar', 'Entertainment'], ['JioHotstar', 'Entertainment'], ['JioCinema', 'Entertainment'],
  ['YouTube Premium', 'Entertainment'], ['YouTube Music', 'Entertainment'], ['YouTube', 'Entertainment'],
  ['BookMyShow', 'Entertainment'], ['PVR Cinemas', 'Entertainment'], ['PVR', 'Entertainment'], ['INOX', 'Entertainment'],
  ['Sony LIV', 'Entertainment'], ['SonyLIV', 'Entertainment'], ['ZEE5', 'Entertainment'], ['Apple Music', 'Entertainment'],
  ['Steam', 'Entertainment'],

  // Shopping
  ['Amazon', 'Shopping'], ['Flipkart', 'Shopping'], ['Myntra', 'Shopping'], ['Ajio', 'Shopping'], ['Meesho', 'Shopping'],
  ['Nykaa', 'Shopping'], ['Decathlon', 'Shopping'], ['IKEA', 'Shopping'], ['H&M', 'Shopping'], ['Zara', 'Shopping'],
  ['Zudio', 'Shopping'], ['Westside', 'Shopping'], ['Pantaloons', 'Shopping'], ['Nike', 'Shopping'],
  ['Reliance Digital', 'Shopping'], ['Reliance Smart', 'Shopping'], ['DMart', 'Shopping'], ['Dmart Avenue', 'Shopping'],
  ['Croma', 'Shopping'], ['Vijay Sales', 'Shopping'], ['Lenskart', 'Shopping'], ['FirstCry', 'Shopping'],

  // Transport
  ['Uber', 'Transport'], ['Ola', 'Transport'], ['Rapido', 'Transport'], ['Namma Yatri', 'Transport'],
  ['Metro', 'Transport'], ['IRCTC', 'Transport'], ['RedBus', 'Transport'], ['MakeMyTrip', 'Transport'],
  ['Goibibo', 'Transport'], ['IndiGo', 'Transport'], ['Air India', 'Transport'], ['Yulu', 'Transport'],
  ['Bounce', 'Transport'], ['Shell Petrol', 'Transport'], ['HP Petrol', 'Transport'], ['Indian Oil', 'Transport'],
  ['Bharat Petroleum', 'Transport'], ['FASTag', 'Transport'],

  // Utilities
  ['Jio', 'Utilities'], ['Airtel', 'Utilities'], ['Vi', 'Utilities'], ['BSNL', 'Utilities'],
  ['Electricity Board', 'Utilities'], ['Water Board', 'Utilities'], ['Gas', 'Utilities'], ['Tata Power', 'Utilities'],
  ['Adani Electricity', 'Utilities'], ['Broadband', 'Utilities'], ['ACT Fibernet', 'Utilities'], ['Tata Play', 'Utilities'],
  ['BillDesk', 'Utilities'], ['JioFiber', 'Utilities'], ['Airtel Broadband', 'Utilities'],

  // Housing
  ['Rent', 'Housing'], ['Housing Society', 'Housing'], ['Maintenance', 'Housing'], ['Property Tax', 'Housing'],
  ['Home Loan EMI', 'Housing'], ['NoBroker', 'Housing'], ['Urban Company', 'Housing'], ['Stanza Living', 'Housing'],

  // Health & Fitness
  ['Gym', 'Health & Fitness'], ['Cult Fit', 'Health & Fitness'], ['Apollo Pharmacy', 'Health & Fitness'],
  ['Netmeds', 'Health & Fitness'], ['PharmEasy', 'Health & Fitness'], ['1mg', 'Health & Fitness'],
  ['Tata 1mg', 'Health & Fitness'], ['MedPlus', 'Health & Fitness'], ['Practo', 'Health & Fitness'],

  // Savings
  ['Zerodha', 'Savings'], ['Groww', 'Savings'], ['Upstox', 'Savings'], ['Angel One', 'Savings'],
  ['LIC', 'Savings'], ['INDmoney', 'Savings'], ['Kuvera', 'Savings'],

  // Generic placeholders
  ['ATM Withdrawal', 'Miscellaneous'], ['Bank Transfer', 'Miscellaneous'], ['Cash', 'Miscellaneous'],
  ['UPI', 'Miscellaneous'], ['UPI Payment', 'Miscellaneous'],
]);

const EXACT_LOOKUP_LOWER = new Map<string, string>();
EXACT_LOOKUP.forEach((val, key) => {
  EXACT_LOOKUP_LOWER.set(key.toLowerCase(), val);
});

const TELECOM_RECHARGE_AMOUNTS = new Set([
  149, 155, 179, 199, 209, 239, 249, 269, 299, 319, 349, 399, 449,
  479, 533, 549, 599, 666, 719, 749, 839, 999, 1499, 1799, 2999, 3599,
]);

// Order matters: specific tea/coffee/snacks rules run BEFORE broad Food & Dining patterns
const CATEGORY_PATTERNS: [RegExp, string][] = [
  [
    /chai\s*point|chaayos|tea\s*post|chai\s*sutta|tapri|\bchai\b|\btea\s*stall|\btea\s*bar|starbucks|blue\s*tokai|third\s*wave|cafe\s*coffee\s*day|\bccd\b|barista|coffee|caf[eé]|bak(?:ery|ers)|cake|pastry|sweet\s*mart|mithai|namkeen|snacks?|samosa|kachori|vada\s*pav|poha|chaat|panipuri|pani\s*puri|golgappa|dunkin|baskin|krispy|naturals?\s*ice|ice\s*cream|juice\s*(?:bar|center|corner)|lassi|shake|sandwich|momo/i,
    'Chai & Snacks',
  ],
  [
    /swiggy|zomato|eatsure|magicpin|blinkit|zepto|instamart|bigbasket|dunzo|food|restaurant|restro|bistro|mcdonald|mcd\b|domino|pizza|burger|kfc|subway|wendy|taco|haldiram|bikanervala|barbeque|bbq|biryani|behrouz|faasos|ovenstory|box8|wow\s*momo|amul|mother\s*dairy|dairy|milk\s*booth|tiffin|mess\b|canteen|dhaba|udupi|darshini|hotel|bhojanalaya|rasoi|kitchen|dining|dineout|eazy\s*diner|shawarma|roll|tadka|thali|dosa|idli|kebabs?|tandoor/i,
    'Food & Dining',
  ],
  [
    /uber|ola\b|olacabs|rapido|namma\s*yatri|blu\s*smart|meru|indrive|porter|metro|dmrc|bmrc|cmrl|mmrda|irctc|railway|indian\s*rail|rail\b|redbus|abhibus|bus\b|makemytrip|goibibo|cleartrip|easemytrip|ixigo|yatra|indigo|air\s*india|vistara|spicejet|akasa|flight|airline|airport|yulu|bounce|vogo|zoomcar|revv|fastag|nhai|toll|petrol|diesel|fuel|ev\s*charg|charging\s*station|filling\s*station|service\s*station|indian\s*oil|iocl|bharat\s*petroleum|bpcl|hindustan\s*petroleum|hpcl|\bhp\s*pay|shell|nayara|jio\s*bp|essar|cng|auto\s*rickshaw|cab\b|taxi|parking|garage|tyre|car\s*wash|motors?/i,
    'Transport',
  ],
  [
    /netflix|spotify|prime\s*video|amazon\s*prime|hotstar|disney|jiocinema|sonyliv|sony\s*liv|zee5|aha\b|hoichoi|voot|youtube|yt\s*premium|yt\s*music|apple\s*(?:music|tv|one)|gaana|wynk|jiosaavn|audible|kindle|bookmyshow|paytm\s*insider|district|pvr|inox|cinepolis|miraj|carnival\s*cinema|movie|cinema|theatre|multiplex|steam|playstation|psn|xbox|nintendo|epic\s*games|riot|valorant|bgmi|pubg|dream11|mpl|my11circle|zupee|winzo|gaming|game|arcade|bowling|smaaash|timezone|wonderla|imagica|amusement|club\b|pub\b|lounge/i,
    'Entertainment',
  ],
  [
    /jio|rjio|airtel|bharti|vodafone|\bvi\b|bsnl|mtnl|act\s*fibernet|hathway|tikona|excitel|tata\s*play|tata\s*sky|dish\s*tv|d2h|sun\s*direct|recharge|prepaid|postpaid|broadband|wifi|internet|fiber|electricity|bescom|mseb|mahadiscom|tsspdcl|tneb|tangedco|uppcl|wbsetcl|bses|tata\s*power|adani\s*elec|torrent\s*power|cesc|power\s*corp|electric|water\s*board|bwssb|djb|hmwssb|indane|bharat\s*gas|hp\s*gas|mahanagar\s*gas|igl|adani\s*gas|gujarat\s*gas|lpg|cylinder|gas\s*agency|billdesk|bbps|bharat\s*bill|ebill|utility|municipal|telecom/i,
    'Utilities',
  ],
  [
    /apollo|pharmeasy|netmeds|1mg|tata\s*1mg|medplus|wellness\s*forever|frank\s*ross|pharmacy|pharma|medicals?|medicos|chemist|druggist|medicine|hospital|clinic|nursing\s*home|healthcare|fortis|max\s*health|manipal|narayana|medanta|aiims|aster|kauvery|kims|care\s*hospital|cloudnine|motherhood|practo|lybrate|mfine|dr\s*lal|lal\s*path|thyrocare|metropolis|srl\s*diag|vijaya\s*diag|diagnostic|pathology|lab\b|scan|x-?ray|mri|dental|dentist|eye\s*care|optical|opticians|doctor|dr\.\s|gym|cult\.?fit|cure\.?fit|gold'?s\s*gym|anytime\s*fitness|fitness|yoga|zumba|nutrition|healthkart|muscleblaze|protein|salon|spa\b|barber|parlour/i,
    'Health & Fitness',
  ],
  [
    /amazon|flipkart|myntra|ajio|meesho|nykaa|tatacliq|snapdeal|shopclues|jiomart|dmart|d-mart|avenue\s*supermarts|reliance\s*(?:smart|fresh|digital|trends|retail)|more\s*retail|spencer|star\s*bazaar|vishal\s*mega|big\s*bazaar|zudio|westside|pantaloons|lifestyle|shoppers\s*stop|max\s*fashion|h&m|zara|uniqlo|decathlon|ikea|pepperfry|urban\s*ladder|firstcry|lenskart|titan|tanishq|kalyan\s*jewel|malabar\s*gold|croma|vijay\s*sales|poorvika|sangeetha|kirana|general\s*store|supermarket|hypermarket|provision|grocery|groceries|mart\b|store\b|shop\b|mall\b|fashion|garments|textiles|apparel|footwear|shoes|bata|khadi|stationery|book\s*depot|xerox|fancy\s*store|emart|bazar|bazaar|hardware/i,
    'Shopping',
  ],
  [
    /rent\b|house\s*rent|room\s*rent|pg\b|paying\s*guest|hostel|stanza\s*living|zolostays|colive|nestaway|nobroker|magicbricks|99acres|housing\.com|mygate|adda|apnacomplex|society|maintenance|home\s*loan|housing\s*loan|hdfc\s*ltd|lic\s*housing|property\s*tax|plumber|electrician|carpenter|urban\s*company|urbanclap|laundry|dry\s*clean|tumbledry|landlord|flat\s*rent/i,
    'Housing',
  ],
  [
    /zerodha|groww|upstox|angel\s*one|angel\s*broking|5paisa|icici\s*direct|hdfc\s*sec|kotak\s*sec|motilal|sharekhan|edelweiss|paytm\s*money|et\s*money|kuvera|coin\b|indmoney|smallcase|mutual\s*fund|sip\b|nippon|sbi\s*mf|hdfc\s*mf|icici\s*pru|axis\s*mf|mirae|parag\s*parikh|quant\s*mf|uti\s*mf|dsp\s*mf|aditya\s*birla|lic\b|life\s*insurance|star\s*health|hdfc\s*ergo|icici\s*lombard|bajaj\s*allianz|max\s*life|sbi\s*life|tata\s*aia|policybazaar|ditto|insurance|premium|ppf\b|nps\b|epfo|fixed\s*deposit|recurring\s*deposit|gold\s*bond|jar\s*app|gullak|invest/i,
    'Savings',
  ],
];

const PAYMENT_GATEWAY_PREFIX_RE = /^(?:rzp\s*\*|razorpay\s*\*|pytm\s*\*|paytm\s*\*|bharatpe\.?|gp(?:ay)?\s*\*|phonepe\s*\*|cashfree\s*\*|pinelabs\s*\*|upi\/(?:dr|cr|p2m|p2p)\/\d*\/?)/i;
const VPA_BANK_HANDLE_RE = /@(?:ok(?:icici|axis|hdfcbank|sbi)|ybl|ibl|axl|paytm|ptyes|ptaxis|pthdfc|ptsbi|apl|rapl|upi|sbi|icici|hdfcbank|axisbank|kotak|fbpe|freecharge|airtel|jio|Slice|indus|federal|barodampay)\b/i;
const CITY_SUFFIX_RE = /\b(?:blr|bengaluru|bangalore|del|delhi|ncr|mum|mumbai|hyd|hyderabad|pun|pune|chn|chennai|kol|kolkata|ggn|gurgaon|gurugram|noida|ind)\b$/i;

export interface MerchantSignal {
  cleaned: string;
  vpaStem: string;
  isAnonymousQr: boolean;
}

/**
 * Normalize raw payment gateway wrappers, UPI VPA suffixes, and city codes
 * so "RZP*SWIGGY BLR" or "zomato@hdfcbank" cleanly surfaces brand tokens.
 */
export function extractMerchantSignals(merchant: string, rawText?: string): MerchantSignal {
  const input = (merchant || '').trim();
  let working = input.replace(PAYMENT_GATEWAY_PREFIX_RE, ' ');

  // Detect anonymous random QR / numeric VPAs like paytmqr281005050101@paytm or bharatpe.9001234
  const isAnonymousQr = /(?:paytmqr|bharatpe\.?\d|gpayqr|phonepe\.?\d)/i.test(input);

  // Pull handle stem from VPAs inside either merchant or rawText (e.g. "swiggy.store@okaxis" -> "swiggy store")
  let vpaStem = '';
  const combined = `${input} ${rawText || ''}`;
  const vpaMatch = combined.match(/([a-z0-9._-]{2,})@[a-z0-9]{2,}/i);
  if (vpaMatch?.[1]) {
    const rawStem = vpaMatch[1]
      .replace(/(?:paytmqr\d+|bharatpe\d*|\d{5,})/gi, '')
      .replace(/[._-]+/g, ' ')
      .trim();
    if (rawStem.length >= 2 && !/^(?:upi|paytm|gpay|phonepe|ybl)$/i.test(rawStem)) {
      vpaStem = rawStem;
    }
  }

  working = working
    .replace(VPA_BANK_HANDLE_RE, ' ')
    .replace(/[._*]+/g, ' ')
    .replace(/[-/]\d{3,}$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(CITY_SUFFIX_RE, '')
    .trim();

  return {
    cleaned: working,
    vpaStem,
    isAnonymousQr,
  };
}

export function categorize(
  merchantName: string,
  type?: 'debit' | 'credit',
  rawText?: string,
  context?: CategorizeContext
): string {
  const combinedForCredit = `${merchantName || ''} ${rawText || ''}`;

  if (type === 'credit') {
    if (/\b(?:refund|cashback|reversal|reversed)\b/i.test(combinedForCredit)) {
      return 'Refund';
    }
    if (/\b(?:salary|stipend|payroll|wages)\b/i.test(combinedForCredit)) {
      return 'Salary';
    }
    return 'Income';
  }

  if (!merchantName) return 'Miscellaneous';

  const signals = extractMerchantSignals(merchantName, rawText);
  const candidateNames = [merchantName, signals.cleaned, signals.vpaStem].filter(Boolean);

  // 1. Explicit User Correction Overrides (highest precedence)
  try {
    const override = learnedCategorizer.getUserOverride(...candidateNames);
    if (override && override !== 'Misc' && override !== 'Miscellaneous') {
      return override;
    }
  } catch {}

  // 2. Confirmed Historical Ledger Match / Tracked Subscriptions
  if (context?.knownMerchantCategories) {
    for (const candidate of candidateNames) {
      const key = normalizeOverrideKey(candidate);
      const prevCat = key ? context.knownMerchantCategories.get(key) : undefined;
      if (prevCat && prevCat !== 'Miscellaneous') {
        return prevCat;
      }
    }
  }
  if (context?.subscriptionMerchants) {
    for (const candidate of candidateNames) {
      const key = normalizeOverrideKey(candidate);
      if (key && context.subscriptionMerchants.has(key)) {
        return 'Entertainment';
      }
    }
  }

  // 3. Deterministic Exact Lookup (cleaned & VPA-stripped variants)
  for (const candidate of candidateNames) {
    const exactMatch = EXACT_LOOKUP_LOWER.get(candidate.toLowerCase().trim());
    if (exactMatch) {
      return exactMatch;
    }
  }

  // 4. Deterministic Regex Rules on Merchant -> Normalized Handle -> Raw SMS Body
  for (const candidate of candidateNames) {
    for (const [pattern, category] of CATEGORY_PATTERNS) {
      if (pattern.test(candidate)) {
        return category;
      }
    }
  }

  if (rawText) {
    for (const [pattern, category] of CATEGORY_PATTERNS) {
      if (pattern.test(rawText)) {
        return category;
      }
    }
  }

  // 5. Contextual Heuristics (Amount + Payment Wrapper Hints)
  const amount = context?.amount;
  if (amount && amount > 0) {
    const fullContext = `${merchantName} ${signals.cleaned} ${rawText || ''}`;
    if (TELECOM_RECHARGE_AMOUNTS.has(Math.round(amount)) && /(?:prepaid|recharge|mobile|plan|pack|sim)/i.test(fullContext)) {
      return 'Utilities';
    }
    if (signals.isAnonymousQr && amount <= 80) {
      return 'Chai & Snacks';
    }
    if (amount >= 3000 && amount % 500 === 0 && /(?:rent|landlord|flat|broker|society|maintenance|lease)/i.test(fullContext)) {
      return 'Housing';
    }
  }

  // 6. On-Device Naive Bayes ML Fallback (high confidence threshold avoids n-gram hijacking of unseen names)
  try {
    const mlInput = signals.cleaned || merchantName;
    if (mlInput && !signals.isAnonymousQr) {
      const mlPrediction = learnedCategorizer.predict(mlInput);
      if (
        mlPrediction.confidence >= 0.72 &&
        mlPrediction.category &&
        mlPrediction.category !== 'Misc' &&
        mlPrediction.category !== 'Miscellaneous'
      ) {
        return mlPrediction.category;
      }
    }
  } catch {}

  return 'Miscellaneous';
}

/**
 * Async helper for transaction creation flows: resolves past confirmed merchant
 * categories and tracked subscriptions from Dexie before classifying.
 */
export async function categorizeWithHistory(
  merchantName: string,
  type?: 'debit' | 'credit',
  rawText?: string,
  amount?: number
): Promise<string> {
  if (type === 'credit' || !merchantName) {
    return categorize(merchantName, type, rawText, { amount });
  }

  const signals = extractMerchantSignals(merchantName, rawText);
  const candidateKeys = new Set(
    [merchantName, signals.cleaned, signals.vpaStem]
      .map(normalizeOverrideKey)
      .filter(Boolean)
  );

  const knownMerchantCategories = new Map<string, string>();
  const subscriptionMerchants = new Set<string>();

  try {
    const [allTxns, subs] = await Promise.all([
      db.transactions.toArray(),
      db.subscriptions.toArray(),
    ]);

    // Frequency map for past confirmed transactions matching this merchant
    const counts = new Map<string, Map<string, number>>();
    for (const tx of allTxns) {
      if (!tx.category || tx.category === 'Miscellaneous' || ['SecretVault', 'SecretVault_Processed'].includes(tx.category)) {
        continue;
      }
      const txSignals = extractMerchantSignals(tx.merchant_clean || tx.merchant_raw || '');
      const txKeys = [tx.merchant_clean, tx.merchant_raw, txSignals.cleaned, txSignals.vpaStem]
        .map(k => normalizeOverrideKey(k || ''))
        .filter(Boolean);

      for (const k of txKeys) {
        if (!candidateKeys.has(k)) continue;
        let catMap = counts.get(k);
        if (!catMap) {
          catMap = new Map();
          counts.set(k, catMap);
        }
        catMap.set(tx.category, (catMap.get(tx.category) || 0) + 1);
      }
    }

    counts.forEach((catMap, key) => {
      let bestCat = '';
      let bestCount = 0;
      catMap.forEach((cnt, cat) => {
        if (cnt > bestCount) {
          bestCount = cnt;
          bestCat = cat;
        }
      });
      if (bestCat) knownMerchantCategories.set(key, bestCat);
    });

    for (const sub of subs) {
      const subKey = normalizeOverrideKey(sub.merchant);
      if (subKey) subscriptionMerchants.add(subKey);
    }
  } catch {}

  return categorize(merchantName, type, rawText, {
    amount,
    knownMerchantCategories,
    subscriptionMerchants,
  });
}

/**
 * Active Learning Feedback Loop:
 * Call whenever user edits/re-categorizes a transaction.
 */
export function recordCategoryCorrection(
  merchant: string,
  newCategory: string,
  oldCategory?: string,
  extraAliases: string[] = []
) {
  if (!merchant || !newCategory) return;
  const signals = extractMerchantSignals(merchant);
  const aliases = [signals.cleaned, signals.vpaStem, ...extraAliases].filter(Boolean);
  learnedCategorizer.learnFromCorrection(merchant, newCategory, oldCategory, aliases);
}

export function categorizeBatch(merchants: string[]): string[] {
  return merchants.map(m => categorize(m));
}
