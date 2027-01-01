/**
 * End-to-end smoke tests for the kite-x402-dynamic-pricing engine.
 *
 * Covers three concerns:
 *   1. Operation lifecycle: `processOperation` creates a PENDING record with an `op_`-prefixed id.
 *   2. x402 receipts: `X402PaymentHandler` generates receipts bound to the payer and rejects
 *      requirements whose `expiry` has already passed.
 *   3. Verified flow: supplying a valid receipt transitions an operation to VERIFIED and is
 *      reflected in `getStats()`.
 *
 * Run with: `npm test` (or execute this file directly via ts-node).
 */
import assert from "assert";
import { X402DynamicPricing } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * Executes the full assertion suite and logs progress to stdout.
 * Throws (via `assert`) on the first failing expectation.
 */
function runTests() {
  console.log("Running test suite for kite-x402-dynamic-pricing...");

  // Shared engine configuration used across all test cases.
  const config = {
    agentId: "test-agent-001",
    accountAddress: "0x1111111111111111111111111111111111111111",
    rpcEndpoint: "https://rpc-testnet.gokite.ai",
    settlementThreshold: 1000000n,
    timeoutMs: 5000,
  };

  const engine = new X402DynamicPricing(config, "mock-private-key-12345");
  engine.initialize();

  // Test 1: Operation processing
  // A freshly submitted operation should be queued as PENDING with a generated `op_` id.
  const op = engine.processOperation({ action: "test_inference", query: "kite-protocol" });
  assert.strictEqual(op.status, "PENDING");
  assert.ok(op.id.startsWith("op_"));

  // Test 2: x402 receipt generation & verification
  // A receipt produced for a valid, unexpired requirement must verify against that requirement.
  const handler = new X402PaymentHandler("test-key", config.accountAddress);
  const requirement: X402PaymentRequirement = {
    scheme: "x402",
    network: "kite-testnet",
    chainId: 2368,
    payee: "0x2222222222222222222222222222222222222222",
    amount: 500000n,
    tokenAddress: "0x0000000000000000000000000000000000000000",
    nonce: "nonce-9988",
    expiry: Date.now() + 60000,
  };

  const receipt = handler.generateReceipt(requirement);
  assert.strictEqual(receipt.payer, config.accountAddress);
  assert.ok(handler.verifyReceipt(receipt, requirement));

  // Test 2b: Boundary check - expired requirement must be rejected
  // Even a structurally valid receipt must fail verification once the requirement has expired.
  const expiredRequirement: X402PaymentRequirement = {
    ...requirement,
    nonce: "nonce-expired-0001",
    expiry: Date.now() - 1000,
  };
  const expiredReceipt = handler.generateReceipt(expiredRequirement);
  assert.strictEqual(handler.verifyReceipt(expiredReceipt, expiredRequirement), false);

  // Test 3: Verified operation processing
  // Passing a valid receipt should mark the operation VERIFIED and update aggregate stats.
  const verifiedOp = engine.processOperation({ action: "paid_execution" }, receipt);
  assert.strictEqual(verifiedOp.status, "VERIFIED");

  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  console.log("✅ All kite-x402-dynamic-pricing test assertions passed successfully!");
}

runTests();
