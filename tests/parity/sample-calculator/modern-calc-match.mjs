#!/usr/bin/env node
/**
 * Modernized fee & tax calculator preserving exact legacy half-up cent rounding.
 */
import fs from "node:fs";

function roundHalfUpCents(value) {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.floor(Math.abs(value) * 100 + 0.5 + 1e-12)) / 100;
}

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const principal = Number(input.principal);
const rate = Number(input.rate);

const fee = roundHalfUpCents(principal * rate);
const total = roundHalfUpCents(principal + fee);

process.stdout.write(
  JSON.stringify({
    account_id: String(input.account_id),
    principal,
    fee,
    total,
  }) + "\n"
);
