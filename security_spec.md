# Security Specification — JUST 2010 Storefront

## 1. Data Invariants
1. **Identity & Email Verification**: All writes and private reads require `request.auth != null && request.auth.token.email_verified == true`.
2. **Order Ownership & PII Isolation**: An `Order` document (`/orders/{orderId}`) contains PII (`customerName`, `customerPhone`, `address`) and may ONLY be read (`get`/`list`) by its `userId == request.auth.uid` or a verified store admin (`isAdmin()`).
3. **Order Lifecycle Integrity**:
   - Clients can only create orders with initial `status == 'pending'`, `createdAt == request.time`, and `updatedAt == request.time`.
   - Customers can ONLY cancel their own order when `existing().status == 'pending'` (Action: `cancelOrder`, changing only `status` to `'cancelled'` and `updatedAt`).
   - Only `isAdmin()` can transition orders through `'confirmed'`, `'shipping'`, `'delivered'`, or `'cancelled'`.
   - Terminal states (`'delivered'`, `'cancelled'`) are locked against non-admin updates.
4. **Atomic Order + Line Items**: Every `/orders/{orderId}/items/{itemId}` creation must verify `existsAfter(/databases/$(database)/documents/orders/$(orderId))` and `getAfter(...).data.userId == request.auth.uid` so orphaned items cannot be created without a valid parent order owned by the caller.
5. **Strict Path & Payload Bounds**: Every document ID matches `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), every string has explicit `.size()` bounds, and every create/update checks strict key allowlists (`hasAll` + `hasOnly` / `affectedKeys().hasOnly()`).

## 2. "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Email Order**: Authenticated user with `email_verified: false` attempts `create` on `/orders/ord_1`.
2. **Identity Spoofing**: User `uid_A` creates `/orders/ord_2` with `userId: "uid_B"`.
3. **Status Shortcutting on Create**: User `uid_A` creates `/orders/ord_3` with `status: "delivered"`.
4. **Timestamp Forgery**: User `uid_A` creates `/orders/ord_4` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
5. **Shadow Ghost Field**: User `uid_A` creates `/orders/ord_5` including `"isPaid": true` or `"discountOverride": 99`.
6. **PII Cross-Read (`get`)**: User `uid_B` attempts `get(/orders/ord_1)` owned by `uid_A`.
7. **Unscoped List Query**: User `uid_B` attempts `list(/orders)` without `where("userId", "==", uid_B)`.
8. **Customer Self-Confirm**: User `uid_A` updates `/orders/ord_1` changing `status` from `'pending'` to `'confirmed'`.
9. **Terminal State Tampering**: User `uid_A` updates `/orders/ord_1` from `'delivered'` to `'cancelled'`.
10. **Price Manipulation on Update**: User `uid_A` updates `/orders/ord_1` changing `totalAmount` to `1`.
11. **Oversized ID Poisoning**: User `uid_A` writes `/orders/${"a".repeat(200)}`.
12. **Orphaned OrderItem Injection**: User `uid_A` writes `/orders/nonexistent/items/item_1` without a batch parent order, or writes into `uid_B`'s order.
