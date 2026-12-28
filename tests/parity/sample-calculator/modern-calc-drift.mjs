#!/usr/bin/env node
/**
 * Modernized calculator with a subtle rounding discrepancy (truncation instead of half-up).
 */
import fs from "node:fs";

function truncateCents(value) {
  return Math.trunc(value * 100) / 100;
}

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const principal = Number(input.principal);
const rate = Number(input.rate);

const fee = truncateCents(principal * rate);
const total = truncateCents(principal + fee);

process.stdout.write(
  JSON.stringify({
    account_id: String(input.account_id),
    principal,
    fee,
    total,
  }) + "\n"
);
