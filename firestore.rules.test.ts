/**
 * Security Rule Verification Harness for JUST 2010 Storefront
 * Covers all 12 Dirty Dozen payloads defined in security_spec.md.
 */

export const dirtyDozenPayloads = [
  {
    id: '1_unverified_email_order',
    operation: 'create',
    path: 'orders/ord_unverified',
    auth: { uid: 'userA', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '2_identity_spoofing',
    operation: 'create',
    path: 'orders/ord_spoof',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userB', status: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '3_status_shortcutting',
    operation: 'create',
    path: 'orders/ord_shortcut',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userA', status: 'delivered' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '4_timestamp_forgery',
    operation: 'create',
    path: 'orders/ord_time',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '5_shadow_ghost_field',
    operation: 'create',
    path: 'orders/ord_ghost',
    auth: { uid: 'userA', email_verified: true },
    payload: { userId: 'userA', isPaid: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '6_pii_cross_read',
    operation: 'get',
    path: 'orders/ord_owned_by_A',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '7_unscoped_list_query',
    operation: 'list',
    path: 'orders',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '8_customer_self_confirm',
    operation: 'update',
    path: 'orders/ord_owned_by_A',
    auth: { uid: 'userA', email_verified: true },
    payload: { status: 'confirmed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '9_terminal_state_tampering',
    operation: 'update',
    path: 'orders/ord_delivered_A',
    auth: { uid: 'userA', email_verified: true },
    payload: { status: 'cancelled' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '10_price_manipulation_update',
    operation: 'update',
    path: 'orders/ord_owned_by_A',
    auth: { uid: 'userA', email_verified: true },
    payload: { totalAmount: 1, status: 'cancelled' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '11_oversized_id_poisoning',
    operation: 'create',
    path: `orders/${'a'.repeat(200)}`,
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: '12_orphaned_order_item_injection',
    operation: 'create',
    path: 'orders/nonexistent_order/items/item_1',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
