// Valid-HTML check for the served markup (issue #263, W3). Uses html-validate's own `html-validate:standard`
// preset: it holds only the rules that check against the HTML standard (duplicate ids, content models, close
// order and the like) and leaves out style rules, so nothing here is a house opinion (constitution Principle III).
// A static loader means no `.htmlvalidate.json` is looked up.
import { HtmlValidate, StaticConfigLoader } from "html-validate";

const validator = new HtmlValidate(new StaticConfigLoader({ extends: ["html-validate:standard"] }));

/** One `ruleId line:column message` string for each error the preset reports; `[]` for valid HTML. */
export async function htmlErrors(html: string): Promise<string[]> {
  const report = await validator.validateString(html);
  return report.results
    .flatMap((result) => result.messages)
    .filter((message) => message.severity === 2)
    .map((message) => `${message.ruleId} ${message.line}:${message.column} ${message.message}`);
}
