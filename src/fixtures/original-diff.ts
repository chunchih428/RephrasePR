import {parseUnifiedDiff} from '@/domain/diff-parser'
import type {ChangedFile} from '@/domain/review-stack'

export const FIXTURE_ORIGINAL_DIFF_RAW = `diff --git a/src/checkout/call-sites.ts b/src/checkout/call-sites.ts
new file mode 100644
index 0000000..a7e01c8
--- /dev/null
+++ b/src/checkout/call-sites.ts
@@ -0,0 +1,9 @@
+import type {CheckoutService} from './checkout-service'
+
+export function checkoutWallet(service: CheckoutService, orderId: string, cents: number) {
+  return service.checkout(orderId, cents)
+}
+
+export function checkoutInvoice(service: CheckoutService, orderId: string, cents: number) {
+  return service.checkout(orderId, cents)
+}
diff --git a/src/checkout/checkout-service.ts b/src/checkout/checkout-service.ts
index e6eb768..e72e19e 100644
--- a/src/checkout/checkout-service.ts
+++ b/src/checkout/checkout-service.ts
@@ -1,12 +1,16 @@
-export interface LegacyGateway {
-  charge(orderId: string, cents: number): Promise<string>
-}
+import {authorizeWithLifecycle} from '../payments/authorization-lifecycle'
+import type {PaymentProvider} from '../payments/provider'

 export class CheckoutService {
-  constructor(private readonly gateway: LegacyGateway) {}
+  constructor(private readonly payments: PaymentProvider) {}

-  async checkout(orderId: string, cents: number) {
-    const chargeId = await this.gateway.charge(orderId, cents)
-    return {orderId, chargeId, state: 'confirmed' as const}
+  async checkout(orderId: string, cents: number, signal?: AbortSignal) {
+    const result = await authorizeWithLifecycle(
+      this.payments,
+      {orderId, cents, idempotencyKey: orderId},
+      signal,
+    )
+    if (result.status !== 'authorized') return {orderId, state: 'failed' as const}
+    return {orderId, chargeId: result.authorizationId, state: 'confirmed' as const}
   }
 }
diff --git a/src/payments/authorization-lifecycle.ts b/src/payments/authorization-lifecycle.ts
new file mode 100644
index 0000000..bc14247
--- /dev/null
+++ b/src/payments/authorization-lifecycle.ts
@@ -0,0 +1,10 @@
+import type {AuthorizationRequest, PaymentProvider} from './provider'
+
+export async function authorizeWithLifecycle(
+  provider: PaymentProvider,
+  request: AuthorizationRequest,
+  signal?: AbortSignal,
+) {
+  if (signal?.aborted) throw new Error('Authorization cancelled')
+  return provider.authorize(request)
+}
diff --git a/src/payments/provider.ts b/src/payments/provider.ts
new file mode 100644
index 0000000..74cb812
--- /dev/null
+++ b/src/payments/provider.ts
@@ -0,0 +1,11 @@
+import type {AuthorizationResult} from './result'
+
+export interface AuthorizationRequest {
+  orderId: string
+  cents: number
+  idempotencyKey: string
+}
+
+export interface PaymentProvider {
+  authorize(request: AuthorizationRequest): Promise<AuthorizationResult>
+}
diff --git a/src/payments/result.ts b/src/payments/result.ts
new file mode 100644
index 0000000..3d3b7bc
--- /dev/null
+++ b/src/payments/result.ts
@@ -0,0 +1,4 @@
+export type AuthorizationResult =
+  | {status: 'authorized'; authorizationId: string}
+  | {status: 'declined'; reason: string}
+  | {status: 'unavailable'; retryable: boolean}
`

export const fixtureOriginalDiffFiles: ChangedFile[] = parseUnifiedDiff(FIXTURE_ORIGINAL_DIFF_RAW)
