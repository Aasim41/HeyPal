import assert from 'node:assert';
import { parsePaymentNotification } from '../src/lib/notificationParser';
import { findDuplicateTransaction, merchantsMatch, isGenericMerchantLabel } from '../src/lib/dedup';
import type { DBTransaction } from '../src/lib/db';
import { db, todayISO } from '../src/lib/db';
import { createTransaction, guestLogin, getTransactions } from '../src/lib/api';

console.log('========================================================');
console.log('🔔 RUNNING UPI NOTIFICATION & CROSS-SOURCE DEDUP AUDIT');
console.log('========================================================');

const nowTs = Date.now();
const today = todayISO();

let passed = 0;

function pass(msg: string) {
  console.log(`✅ [PASS] ${msg}`);
  passed++;
}

// 1. Notification Parsing Tests (PhonePe, GPay, Paytm, Bank apps + Promo Rejections)
const phonePeDebit = parsePaymentNotification({
  packageName: 'com.phonepe.app',
  title: 'Paid ₹20 to Chai Point',
  text: 'Payment of ₹20.00 to Chai Point successful via UPI',
  timestamp: nowTs,
});
assert.ok(phonePeDebit && phonePeDebit.amount === 20 && phonePeDebit.type === 'debit');
assert.strictEqual(phonePeDebit.merchant, 'Chai Point');
pass('PhonePe ₹20 debit notification parsed cleanly');

const gpayReceived = parsePaymentNotification({
  packageName: 'com.google.android.apps.nbu.paisa.user',
  title: 'Rahul Sharma paid you ₹500',
  text: 'Deposited to your HDFC Bank account',
  timestamp: nowTs,
});
assert.ok(gpayReceived && gpayReceived.amount === 500 && gpayReceived.type === 'credit');
assert.strictEqual(gpayReceived.merchant, 'Rahul Sharma');
pass('Google Pay incoming credit notification parsed cleanly');

const paytmSmall = parsePaymentNotification({
  packageName: 'net.one97.paytm',
  title: 'Paid ₹45.50 to Zomato',
  text: 'Paid via Paytm UPI from Kotak Bank A/c',
  timestamp: nowTs,
});
assert.ok(paytmSmall && paytmSmall.amount === 45.5 && paytmSmall.type === 'debit');
assert.strictEqual(paytmSmall.merchant, 'Zomato');
pass('Paytm ₹45.50 debit notification parsed cleanly');

const hdfcPush = parsePaymentNotification({
  packageName: 'com.snapwork.hdfc',
  title: 'Transaction Alert',
  text: 'Rs. 199.00 debited from A/c XX1234 to Spotify on 20-12-26. Avl Bal: Rs 12,000.00',
  timestamp: nowTs,
});
assert.ok(hdfcPush && hdfcPush.amount === 199 && hdfcPush.type === 'debit');
assert.strictEqual(hdfcPush.merchant, 'Spotify');
pass('Bank app push notification strips balance and parses exact amount');

// Reject non-transactional promo / request / failed / OTP alerts
assert.strictEqual(parsePaymentNotification({
  packageName: 'com.phonepe.app',
  title: 'Win up to ₹500 Cashback!',
  text: 'Claim your scratch card now before it expires',
  timestamp: nowTs,
}), null);
assert.strictEqual(parsePaymentNotification({
  packageName: 'com.google.android.apps.nbu.paisa.user',
  title: 'Payment request of ₹350 from Aman',
  text: 'Tap to pay ₹350 to Aman',
  timestamp: nowTs,
}), null);
assert.strictEqual(parsePaymentNotification({
  packageName: 'net.one97.paytm',
  title: 'Payment of ₹250 failed',
  text: 'Could not be completed due to bank timeout',
  timestamp: nowTs,
}), null);
assert.strictEqual(parsePaymentNotification({
  packageName: 'com.snapwork.hdfc',
  title: 'OTP Alert',
  text: 'Your OTP is 491820 for Rs. 500 transaction. Do not share.',
  timestamp: nowTs,
}), null);
pass('Promo scratch-cards, payment requests, failed txns & OTP notifications rejected');

// 2. Cross-Source Deduplication Tests (Quick Pay + Notification + SMS)
assert.strictEqual(merchantsMatch('ZOMATO', 'Zomato India'), true);
assert.strictEqual(merchantsMatch('Chai Point', 'Uber Rides'), false);
assert.strictEqual(isGenericMerchantLabel('UPI Payment'), true);
pass('Merchant token matching & generic label classification verified');

const existingNotificationTxn: DBTransaction = {
  id: 'tx-notif-1',
  date: today,
  merchant_raw: 'Paid ₹600 to Zomato',
  merchant_clean: 'Zomato',
  amount: 600,
  amount_paise: 60000,
  status: 'confirmed',
  currency: 'INR',
  category: 'Food & Dining',
  type: 'debit',
  source: 'auto_notification',
  created_at: new Date(nowTs).toISOString(),
};

// Bank SMS arriving 2 minutes later for same ₹600 payment with generic merchant -> MUST match as duplicate
const smsDupGeneric = findDuplicateTransaction(
  {
    amount: 600,
    date: today,
    merchant: 'UPI Payment',
    type: 'debit',
    timestampMs: nowTs + 2 * 60 * 1000,
    source: 'auto_sms',
  },
  [existingNotificationTxn]
);
assert.ok(smsDupGeneric && smsDupGeneric.id === 'tx-notif-1', 'Generic SMS within 5m must dedup against notification');
pass('Bank SMS with generic merchant deduplicated against push notification');

// Bank SMS arriving 5 minutes later with variant merchant name "Zomato Order" -> MUST match as duplicate
const smsDupVariant = findDuplicateTransaction(
  {
    amount: 600,
    date: today,
    merchant: 'Zomato Order',
    type: 'debit',
    timestampMs: nowTs + 5 * 60 * 1000,
    source: 'auto_sms',
  },
  [existingNotificationTxn]
);
assert.ok(smsDupVariant && smsDupVariant.id === 'tx-notif-1', 'Variant merchant within 15m must dedup');
pass('Bank SMS with variant merchant name deduplicated against push notification');

// Legitimate repeat purchase of ₹600 45 minutes later -> MUST NOT be marked duplicate
const repeatLater = findDuplicateTransaction(
  {
    amount: 600,
    date: today,
    merchant: 'Zomato',
    type: 'debit',
    timestampMs: nowTs + 45 * 60 * 1000,
    source: 'auto_notification',
  },
  [existingNotificationTxn]
);
assert.strictEqual(repeatLater, null, 'Same-amount purchase 45m later must be kept as separate expense');
pass('Separate purchase with same amount outside 15m window preserved');

// Live IndexedDB cross-source dedup & generic enrichment check
await db.transactions.clear();
await guestLogin('Dedup Tester');
await createTransaction({
  date: today,
  merchant: 'UPI Payment',
  amount: 240,
  type: 'debit',
  source: 'quick_pay',
});
// Notification arrives immediately with real merchant "Starbucks" -> enriches existing row instead of duplicating!
await createTransaction({
  date: today,
  merchant: 'Starbucks',
  amount: 240,
  type: 'debit',
  source: 'auto_notification',
});
const finalTxns = await getTransactions();
assert.strictEqual(finalTxns.length, 1, 'Quick Pay + Notification for same ₹240 must produce 1 transaction');
assert.strictEqual(finalTxns[0].merchant_clean, 'Starbucks', 'Generic Quick Pay merchant must upgrade cleanly to Starbucks');
pass('End-to-end IndexedDB cross-source dedup & merchant enrichment verified');

console.log(`\n========================================================`);
console.log(`🏁 NOTIFICATION & DEDUP TESTS: ${passed} PASSED, 0 FAILED (TOTAL: ${passed})`);
console.log(`========================================================\n`);
