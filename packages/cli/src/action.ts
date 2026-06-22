import { appendFileSync } from "node:fs";
import { printResult, runCommitted } from "./run.js";

const autoPost = process.env["INPUT_AUTO-POST"] === "true";
const mode = process.env.INPUT_MODE === "commit" ? "commit" : "daily-summary";
const minScore = Number(process.env["INPUT_MIN-SCORE"] || 75);

runCommitted({ autoPost, mode, minScore })
  .then((result) => {
    printResult(result);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `should-post=${result.decision.shouldPost}\nscore=${result.decision.score}\n`);
  })
  .catch((error) => { console.error(`::error::${error instanceof Error ? error.message : error}`); process.exitCode = 1; });
