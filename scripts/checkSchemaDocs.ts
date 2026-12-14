import { readFileSync } from "node:fs";
import { getTableConfig, MySqlTable } from "drizzle-orm/mysql-core";
import * as schema from "@/db/schema";

/**
 * Fails when a table or column in the Drizzle schema is missing from the
 * Mermaid ER diagram in docs/database.md.
 *
 *   npm run docs:check-schema
 */

const DOC_PATH = "docs/database.md";

type DocTable = { name: string; columns: Set<string> };

function parseMermaidTables(markdown: string): Map<string, DocTable> {
  const tables = new Map<string, DocTable>();
  const header = /^\s*(\w+)\s*\{\s*$/;
  const column = /^\s+[\w()]+\s+(\w+)/;
  let current: DocTable | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    if (current) {
      if (/^\s*\}\s*$/.test(line)) {
        tables.set(current.name, current);
        current = null;
        continue;
      }

      const match = column.exec(line);

      if (match) {
        current.columns.add(match[1]);
      }

      continue;
    }

    const start = header.exec(line);

    if (start) {
      current = { name: start[1], columns: new Set() };
    }
  }

  return tables;
}

const documented = parseMermaidTables(readFileSync(DOC_PATH, "utf8"));
const problems: string[] = [];

for (const value of Object.values(schema)) {
  if (!(value instanceof MySqlTable)) {
    continue;
  }

  const config = getTableConfig(value);
  const doc = documented.get(config.name);

  if (!doc) {
    problems.push(`tabellen ${config.name} mangler i ${DOC_PATH}`);
    continue;
  }

  for (const column of config.columns) {
    if (!doc.columns.has(column.name)) {
      problems.push(`kolonnen ${config.name}.${column.name} mangler i ${DOC_PATH}`);
    }
  }
}

if (problems.length > 0) {
  console.error(`Skjemadokumentasjonen er utdatert (${problems.length} avvik):`);
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  process.exit(1);
}

console.info(
  `Skjemadokumentasjonen er i takt med Drizzle-skjemaet (${documented.size} tabeller).`,
);
