import assert from "node:assert/strict";
import test from "node:test";
import { previewOpportunityCsvImport } from "./opportunityImport.js";
import { createSeedState } from "../store/seed.js";
import type { AppState } from "./types.js";

function stateWithExistingOpportunity(): AppState {
  const state = createSeedState();
  const owner = state.users[0];
  state.opportunities.push({
    id: "opp_existing",
    title: "Renewal Project",
    customerCompany: "Acme GmbH",
    stage: "lead",
    owner: owner.displayName,
    ownerUserId: owner.id,
    ownerUsername: owner.username,
    value: 10000,
    estimatedCloseDate: "2026-12-31",
    currency: "EUR",
    probability: 20,
    status: "open",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
  return state;
}

test("previews opportunity CSV rows as new, duplicate, and invalid", () => {
  const csv = [
    "Title;Customer Company;Stage;Owner;Value;Currency;Probability;Estimated Close Date;Status",
    "New Deal;Beta GmbH;propose;Arthur;25000;EUR;60%;2026-09-30;open",
    " renewal project ; acme gmbh ;lead;Arthur;10000;EUR;20%;2026-12-31;open",
    "Broken Row;Gamma GmbH;lead;Unknown User;5000;EUR;20%;2026-10-01;open",
  ].join("\n");

  const preview = previewOpportunityCsvImport(stateWithExistingOpportunity(), csv);

  assert.equal(preview.newRows.length, 1);
  assert.equal(preview.newRows[0].input.title, "New Deal");
  assert.equal(preview.duplicateRows.length, 1);
  assert.equal(preview.duplicateRows[0].existingOpportunityId, "opp_existing");
  assert.equal(preview.invalidRows.length, 1);
  assert.equal(preview.invalidRows[0].rowNumber, 4);
  assert.match(preview.invalidRows[0].errors.join(" "), /Unknown owner/);
});

test("normalizes German date format in opportunity CSV imports", () => {
  const csv = [
    "Title;Customer Company;Stage;Owner;Value;Currency;Probability;Estimated Close Date;Status",
    "German Date Deal;Beta GmbH;lead;Arthur;12345;EUR;40%;01.01.2026;open",
  ].join("\n");

  const preview = previewOpportunityCsvImport(createSeedState(), csv);

  assert.equal(preview.invalidRows.length, 0);
  assert.equal(preview.newRows.length, 1);
  assert.equal(preview.newRows[0].input.estimatedCloseDate, "2026-01-01");
});

test("normalizes short German date format in opportunity CSV imports", () => {
  const csv = [
    "Title;Customer Company;Stage;Owner;Value;Currency;Probability;Estimated Close Date;Status",
    "Short German Date Deal;Beta GmbH;lead;Arthur;12345;EUR;40%;01.01.26;open",
  ].join("\n");

  const preview = previewOpportunityCsvImport(createSeedState(), csv);

  assert.equal(preview.invalidRows.length, 0);
  assert.equal(preview.newRows.length, 1);
  assert.equal(preview.newRows[0].input.estimatedCloseDate, "2026-01-01");
});
