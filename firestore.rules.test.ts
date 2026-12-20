/**
 * Security Rule Verification Suite for VerveScale SMM Panel
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export const dirtyDozenCases = [
  { name: 'Self-Assigned Admin Escalation', path: '/users/user_1', operation: 'create', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection', path: '/users/user_1', operation: 'create', payload: { isVip: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Cross-User Order Spoofing', path: '/orders/ord_1', operation: 'create', payload: { userId: 'victim_uid' }, expected: 'PERMISSION_DENIED' },
  { name: 'Terminal Order Mutation', path: '/orders/ord_done', operation: 'update', payload: { status: 'Pending' }, expected: 'PERMISSION_DENIED' },
  { name: 'Order Status Shortcut', path: '/orders/ord_2', operation: 'create', payload: { status: 'Completed' }, expected: 'PERMISSION_DENIED' },
  { name: 'Negative Balance Poisoning', path: '/users/user_1', operation: 'update', payload: { balance: -500 }, expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning Attack', path: '/orders/bad$id', operation: 'create', payload: {}, expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Admin Spoof', path: '/orders/ord_1', operation: 'get', payload: { email_verified: false }, expected: 'PERMISSION_DENIED' },
  { name: 'Blanket Order List Scrape', path: '/orders', operation: 'list', payload: {}, expected: 'PERMISSION_DENIED' },
  { name: 'Immutable Ledger Tampering', path: '/transactions/tx_1', operation: 'update', payload: { amount: 99999 }, expected: 'PERMISSION_DENIED' },
  { name: 'Oversized SVG Payload', path: '/creatives/cr_1', operation: 'create', payload: { svgContentLength: 600000 }, expected: 'PERMISSION_DENIED' },
  { name: 'Client-Forged Timestamp', path: '/orders/ord_3', operation: 'create', payload: { createdAt: 'client-clock' }, expected: 'PERMISSION_DENIED' },
];
