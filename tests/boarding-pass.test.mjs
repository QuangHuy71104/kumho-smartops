import assert from "node:assert/strict";
import test from "node:test";
import { boardingCode, boardingWindow, parseBoardingCode } from "../lib/boarding-pass.ts";

const token = "a56f07ba-f8f8-4fb4-a00e-48df69fd8d20";

test("boarding QR contains only a versioned seat credential", () => {
  assert.equal(parseBoardingCode(boardingCode(token)), token);
  assert.equal(parseBoardingCode(boardingCode(token).toUpperCase()), token);
  assert.equal(parseBoardingCode(token), null);
  assert.equal(parseBoardingCode(`https://example.com/${boardingCode(token)}`), null);
  assert.equal(parseBoardingCode(boardingCode(token.replace("-4fb4-", "-1fb4-"))), null);
});

test("boarding opens one hour before departure and closes at the departure instant", () => {
  const departure = Date.parse("2026-12-05T18:00:00+07:00");
  assert.equal(boardingWindow(departure, departure - 3_600_001), "early");
  assert.equal(boardingWindow(departure, departure - 3_600_000), "open");
  assert.equal(boardingWindow(departure, departure - 1), "open");
  assert.equal(boardingWindow(departure, departure), "closed");
});
