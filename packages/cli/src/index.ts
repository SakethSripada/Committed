#!/usr/bin/env node
import "dotenv/config";
import { Command } from "commander";
import { initConfig } from "./config.js";
import { printResult, runCommitted } from "./run.js";

const program = new Command().name("committed").description("Turn meaningful Git progress into build-in-public updates").version("0.1.0");

async function execute(overrides = {}) { printResult(await runCommitted(overrides)); }
program.command("analyze").description("Analyze recent work without publishing").action(() => execute({ autoPost: false }));
program.command("dry-run").description("Analyze and preview a post").action(() => execute({ autoPost: false }));
program.command("post").description("Publish only when autoPost is enabled in config").action(() => execute());
program.command("init").description("Create a safe starter config").action(() => console.log(`Created ${initConfig()}`));
program.action(() => execute({ autoPost: false }));
program.parseAsync().catch((error) => { console.error(`Committed: ${error instanceof Error ? error.message : error}`); process.exitCode = 1; });
