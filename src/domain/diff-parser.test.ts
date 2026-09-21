import {describe, expect, it} from 'vitest'

import {parseHunkHeader, parseUnifiedDiff, summarizeDiffStats} from './diff-parser'

const SAMPLE_GIT_DIFF = `diff --git a/src/payments/provider.ts b/src/payments/provider.ts
new file mode 100644
index 0000000..74cb812
--- /dev/null
+++ b/src/payments/provider.ts
@@ -0,0 +1,7 @@
+import type {AuthorizationResult} from './result'
+
+export interface AuthorizationRequest {
+  orderId: string
+  cents: number
+  idempotencyKey: string
+}
diff --git a/src/checkout/checkout-service.ts b/src/checkout/checkout-service.ts
index 548c772..9a5651a 100644
--- a/src/checkout/checkout-service.ts
+++ b/src/checkout/checkout-service.ts
@@ -1,5 +1,6 @@
+import type {PaymentProvider} from '../payments/provider'
-export interface LegacyGateway {
-  charge(orderId: string, cents: number): Promise<string>
-}

 export class CheckoutService {
`

describe('parseHunkHeader', () => {
  it('parses standard hunk header with lengths', () => {
    const result = parseHunkHeader('@@ -10,5 +12,8 @@ export function test()')
    expect(result).toEqual({
      oldStart: 10,
      oldLength: 5,
      newStart: 12,
      newLength: 8,
    })
  })

  it('parses hunk header with implied lengths of 1', () => {
    const result = parseHunkHeader('@@ -1 +1 @@')
    expect(result).toEqual({
      oldStart: 1,
      oldLength: 1,
      newStart: 1,
      newLength: 1,
    })
  })

  it('returns null for non-hunk line', () => {
    expect(parseHunkHeader('--- a/file.ts')).toBeNull()
  })
})

describe('parseUnifiedDiff', () => {
  it('handles empty diff input', () => {
    expect(parseUnifiedDiff('')).toEqual([])
    expect(parseUnifiedDiff('   \n  ')).toEqual([])
  })

  it('parses multi-file git diff correctly', () => {
    const files = parseUnifiedDiff(SAMPLE_GIT_DIFF)
    expect(files).toHaveLength(2)

    // First file: new file with additions
    const file1 = files[0]
    expect(file1.path).toBe('src/payments/provider.ts')
    expect(file1.additions).toBe(7)
    expect(file1.deletions).toBe(0)
    expect(file1.lines[0]).toEqual({
      oldLine: null,
      newLine: 1,
      kind: 'addition',
      content: "import type {AuthorizationResult} from './result'",
    })

    // Second file: modifications with additions and deletions
    const file2 = files[1]
    expect(file2.path).toBe('src/checkout/checkout-service.ts')
    expect(file2.additions).toBe(1)
    expect(file2.deletions).toBe(3)

    const additionLine = file2.lines.find((l) => l.kind === 'addition')
    expect(additionLine).toBeDefined()
    expect(additionLine?.content).toBe("import type {PaymentProvider} from '../payments/provider'")
    expect(additionLine?.newLine).toBe(1)
    expect(additionLine?.oldLine).toBeNull()

    const deletionLine = file2.lines.find((l) => l.kind === 'deletion')
    expect(deletionLine).toBeDefined()
    expect(deletionLine?.content).toBe('export interface LegacyGateway {')
    expect(deletionLine?.oldLine).toBe(1)
    expect(deletionLine?.newLine).toBeNull()
  })

  it('calculates summary diff stats across files', () => {
    const files = parseUnifiedDiff(SAMPLE_GIT_DIFF)
    const stats = summarizeDiffStats(files)

    expect(stats).toEqual({
      totalAdditions: 8,
      totalDeletions: 3,
      totalFiles: 2,
    })
  })
})
