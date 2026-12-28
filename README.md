# kite-x402-dynamic-pricing

[![KiteAI Ecosystem](https://img.shields.io/badge/Ecosystem-KiteAI-blue.svg)](https://gokite.ai)
[![Protocol](https://img.shields.io/badge/Protocol-x402-purple.svg)](https://x402.org)
[![Network](https://img.shields.io/badge/Network-Kite_Testnet_(2368)-green.svg)](https://rpc-testnet.gokite.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Dynamic Supply-and-Demand Aware x402 API Pricing and Quota Negotiation Engine

---

## 🌟 Overview

**`kite-x402-dynamic-pricing`** is an open-source, production-grade protocol component designed for the **KiteAI** autonomous agent economy. Built directly on top of the **HTTP 402 (x402)** micro-settlement standard and Kite Chain (`eip155:2368`), this module provides seamless, cryptographic payment verification, state synchronization, and verifiable computation for decentralized AI agents.

### 🎯 Key Highlights
* **Native x402 Integration**: Out-of-the-box support for RFC-compliant HTTP 402 payment challenges and instantaneous signed receipt generation.
* **Autonomous Agent Readiness**: Designed for unattended AI worker swarms, orchestrators, and automated DeFi / DePIN pipelines.
* **Tamper-Resistant Verification**: Cryptographically anchored digests ensuring data integrity across high-concurrency RPC invocations.
* **Zero External Bloat**: Clean TypeScript architecture with minimal dependencies, optimized for edge nodes and serverless runtimes.

---

## 🏗️ Architecture

```
[ AI Agent Client / Consumer ]
            |
            | 1. HTTP Request (No Payment)
            v
[ X402DynamicPricing Gateway ]
            |
            | 2. HTTP 402 Payment Required (WWW-Authenticate: x402 ...)
            v
[ Client signs x402 Receipt (Kite Chain) ]
            |
            | 3. Retry with X-Payment-Receipt: <signature>
            v
[ X402DynamicPricing Verified Execution & State Anchor ]
```

> **Verification note:** On step 3, the gateway validates the `X-Payment-Receipt` signature against the challenge issued in step 2 before executing the operation and anchoring state. Validation runs in a fixed order and short-circuits on the first failure:
>
> 1. **Signature recovery** — the receipt signature must recover to a valid signer.
> 2. **Challenge match** — the recovered receipt must match the stored challenge.
> 3. **Expiry check** — the receipt must not be expired.
>
> Malformed or expired receipts are rejected with a fresh HTTP 402 challenge, and the newly issued challenge is returned in the response so the client can re-sign without an additional round trip.
>
> Because the checks short-circuit, a receipt that fails signature recovery is never compared against the stored challenge, and a receipt whose challenge does not match is never checked for expiry. Clients should treat any 402 response as authoritative and re-sign the returned challenge rather than replaying the previous receipt.
>
> **Practical guidance for clients:**
> 1. Read the `WWW-Authenticate` header (and/or the challenge field in the 402 body) from the response, sign *that* challenge, and retry the original request once with the resulting `X-Payment-Receipt`.
> 2. Do not retry the same receipt after a 402 — a replayed receipt will fail the challenge match check and produce another 402.
> 3. If you need to inspect or build receipts manually (e.g. with a custom HTTP client), use the exported `X402PaymentHandler` rather than hand-rolling the header format.

---

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/importantoff/kite-x402-dynamic-pricing.git
cd kite-x402-dynamic-pricing

# Install dependencies
npm install
```

---

## 🚀 Quick Start

```typescript
import { X402DynamicPricing, X402PaymentHandler } from "@importantoff/kite-x402-dynamic-pricing";

// 1. Configure the Agent
const config = {
  agentId: "agent-alpha-01",          // Unique identifier for this agent instance
  accountAddress: "0xYourKiteAddress...", // Kite Chain address that signs x402 receipts
  rpcEndpoint: "https://rpc-testnet.gokite.ai", // Kite Testnet (eip155:2368) RPC
  settlementThreshold: 1000000n,      // Minimum amount (in base units) settled on-chain
  timeoutMs: 5000,                    // Per-request timeout for gateway calls
};

// 2. Initialize the Engine
const engine = new X402DynamicPricing(config, process.env.AGENT_PRIVATE_KEY!);
engine.initialize(); // Must be called before processOperation()

// 3. Process an autonomous task
const result = engine.processOperation({
  action: "agent_inference",
  parameters: { model: "deepseek-r1", context_window: 8192 }
});

// `payloadDigest` is the tamper-resistant digest anchored for this execution.
console.log("Execution Digest:", result.payloadDigest);
```

> **Usage notes:**
> - `initialize()` registers the agent identity and prepares the signing context; calling `processOperation()` before initialization throws.
> - `settlementThreshold` is expressed in the smallest token unit (base units) and controls when accumulated charges are flushed on-chain.
> - `X402PaymentHandler` is exported for clients that need to construct or inspect `X-Payment-Receipt` headers manually, for example when integrating with a custom HTTP client.
> - When a request is rejected with HTTP 402, always re-sign the challenge returned in that response; the previous receipt is no longer valid.

---

## 🧪 Testing

Run the included unit test suite:

```bash
npx ts-node test/engine.test.ts
```

All core state transitions and x402 payment handshakes are fully covered with deterministic assertions. The suite runs against the Kite Testnet RPC configured in the test file and requires Node.js 18+ with `npm install` already completed.

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details. Built with ❤️ for the KiteAI Autonomous Economy.
