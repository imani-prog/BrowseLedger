import { mkdir, writeFile } from "node:fs/promises";
import { Filter, FilterConverter } from "@adguard/dnr-converter";

const FILTER_LISTS = [
  {
    id: "easylist",
    url: "https://easylist.to/easylist/easylist.txt",
    output: "easylist.json",
    ruleLimit: 100000
  },
  {
    id: "easyprivacy",
    url: "https://easylist.to/easylist/easyprivacy.txt",
    output: "easyprivacy.json",
    ruleLimit: 100000
  }
];

const converter = new FilterConverter();
const generated = [];

for (const list of FILTER_LISTS) {
  const response = await fetch(list.url);
  if (!response.ok) throw new Error(`Could not download ${list.id}: HTTP ${response.status}`);
  const content = await response.text();
  if (!content.startsWith("[Adblock Plus")) throw new Error(`${list.id} did not return a filter list`);
  const version = content.match(/^! Version: (.+)$/m)?.[1] || "unknown";

  const [result] = await converter.convert([new Filter(1, content)], {
    maxNumberOfRules: list.ruleLimit
  });
  if (result.limitations.length) {
    throw new Error(`${list.id} exceeded the ${list.ruleLimit}-rule conversion limit`);
  }
  const convertedRules = result.ruleset.getDeclarativeRules();
  const rules = convertedRules.filter((rule) =>
    ["block", "allow", "allowAllRequests"].includes(rule.action.type)
  );
  if (!rules.length) throw new Error(`${list.id} produced no declarative rules`);

  generated.push({
    file: list.output,
    content: `${JSON.stringify(rules)}\n`,
    metadata: {
      id: list.id,
      source: list.url,
      version,
      ruleCount: rules.length,
      unsupportedRuleCount: result.errors.length,
      omittedActionRuleCount: convertedRules.length - rules.length
    }
  });
  console.log(`${list.id}: ${rules.length} block/allow rules; ${result.errors.length} unsupported; ${convertedRules.length - rules.length} non-blocking rules omitted`);
}

const outputDirectory = new URL("../public/rulesets/", import.meta.url);
await mkdir(outputDirectory, { recursive: true });
await Promise.all(generated.map(({ file, content }) => writeFile(new URL(file, outputDirectory), content)));
await writeFile(
  new URL("metadata.json", outputDirectory),
  `${JSON.stringify({ updatedAt: new Date().toISOString(), lists: generated.map(({ metadata }) => metadata) }, null, 2)}\n`
);
