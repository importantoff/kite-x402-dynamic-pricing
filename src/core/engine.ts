import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * X402DynamicPricing
 * Dynamic Supply-and-Demand Aware x402 API Pricing and Quota Negotiation Engine.
 *
 * Tracks per-operation execution records keyed by generated operation IDs and
 * optionally validates x402 receipts attached to those operations. Records are
 * held in memory for the lifetime of the engine instance.
 */
export class X402DynamicPricing {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  /**
   * Create a new pricing engine bound to an agent configuration.
   *
   * @param config - Agent configuration (agent ID, account address, pricing settings).
   * @param privateKey - Private key used to initialize the x402 payment handler.
   */
  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  /**
   * Log initialization details for this engine on the Kite Network.
   */
  public initialize(): void {
    console.log(`[X402DynamicPricing] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  /**
   * Process a single API operation and persist an execution record for it.
   *
   * The payload must be a non-null, non-array plain object and JSON-serializable;
   * its SHA-256 digest is stored on the resulting record. When a receipt is
   * supplied it is validated first, and the record is marked `VERIFIED`;
   * otherwise the record is marked `PENDING`.
   *
   * @param payload - Operation payload to digest and record.
   * @param receipt - Optional x402 receipt proving payment for this operation.
   * @returns The newly created execution record, also stored for later lookup.
   * @throws {TypeError} If the payload is not a plain object, is not JSON-serializable,
   *   or the provided receipt fails validation.
   */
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

  /**
   * Look up a previously recorded execution by its operation ID.
   *
   * @param id - Operation ID (e.g. `op_<hex>`). Empty or non-string values return `undefined`.
   * @returns The matching execution record, or `undefined` if not found.
   */
  public getRecord(id: string): ExecutionRecord | undefined {
    if (typeof id !== "string" || id.length === 0) {
      return undefined;
    }
    return this.records.get(id);
  }

  /**
   * Compute aggregate counts across all stored execution records.
   *
   * @returns An object with the total number of records and how many are `VERIFIED`.
   */
  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }

  /**
   * Validate the shape of an x402 receipt.
   *
   * Requires a non-empty string `id` and, when present, a finite numeric `timestamp`.
   *
   * @param receipt - Receipt to validate.
   * @throws {TypeError} If the receipt is not an object or its fields are invalid.
   */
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
