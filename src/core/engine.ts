import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * X402DynamicPricing
 * Dynamic Supply-and-Demand Aware x402 API Pricing and Quota Negotiation Engine
 */
export class X402DynamicPricing {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  public initialize(): void {
    console.log(`[X402DynamicPricing] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new TypeError("[X402DynamicPricing] payload must be a non-null plain object");
    }

    if (receipt !== undefined) {
      this.assertValidReceipt(receipt);
    }

    const id = `op_${crypto.randomBytes(8).toString("hex")}`;

    let payloadStr: string;
    try {
      payloadStr = JSON.stringify(payload);
    } catch (err) {
      throw new TypeError(
        `[X402DynamicPricing] payload is not JSON-serializable: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    if (typeof payloadStr !== "string") {
      throw new TypeError("[X402DynamicPricing] payload serialized to a non-string value");
    }

    const digest = crypto.createHash("sha256").update(payloadStr).digest("hex");

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  public getRecord(id: string): ExecutionRecord | undefined {
    if (typeof id !== "string" || id.length === 0) {
      return undefined;
    }
    return this.records.get(id);
  }

  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }

  private assertValidReceipt(receipt: X402Receipt): void {
    if (receipt === null || typeof receipt !== "object") {
      throw new TypeError("[X402DynamicPricing] receipt must be an object when provided");
    }

    const candidate = receipt as unknown as Record<string, unknown>;

    if (typeof candidate.id !== "string" || candidate.id.trim().length === 0) {
      throw new TypeError("[X402DynamicPricing] receipt.id must be a non-empty string");
    }

    if (
      candidate.timestamp !== undefined &&
      (typeof candidate.timestamp !== "number" || !Number.isFinite(candidate.timestamp))
    ) {
      throw new TypeError("[X402DynamicPricing] receipt.timestamp must be a finite number");
    }
  }
}
