import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EvidenceTimeline } from "../src/features/disputes/EvidenceTimeline";
import { MandateMeter, bar, meterLabel } from "../src/features/disputes/MandateMeter";
import { checkMandateForm } from "../src/features/mandate/MandatePage";
import { SealedCopies } from "../src/features/receipt/SealedCopies";
import { Hash, hashGroups, shortHash } from "../src/ui/Hash";
import { StatusTag } from "../src/ui/StatusMark";

const H = "0x2d5ac505107357ea4ba4e42265eeba5cedcc63b611409bc572f606dbc1034eb4";

describe("key visuals", () => {
  it("K1 describes itself in words, including the overrun", () => {
    expect(meterLabel(bar.value(1_000_000n), bar.value(1_300_000n))).toBe("Allowed 1 QOR. Spent 1.3 QOR. 0.3 QOR over the mandate.");
    const html = renderToStaticMarkup(<MandateMeter allowed={bar.value(1_000_000n)} spent={bar.value(1_300_000n)} />);
    expect(html).toContain('role="img"');
    expect(html).toContain("+0.3 QOR over");
    expect(html).toContain("hatch");
  });

  it("K1 draws no bar before its check passed, and shows a sealed mandate as sealed", () => {
    const html = renderToStaticMarkup(<MandateMeter allowed={bar.sealed} spent={bar.checking} />);
    expect(html).toContain("Sealed");
    expect(html).toContain("Checking…");
    expect(html).not.toContain("bg-lime\" style");
  });

  it("K2 says who can open the receipt and never invents parties while loading", () => {
    const parties = ["0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B", "0x41dB71E7efA4aD43B4328Df7d544106a9eC002EA", "0x2887C3644A6b433dBFD86Ab74d4e083b9fFB1ce3"];
    const html = renderToStaticMarkup(<SealedCopies bundleHash={H} parties={parties} state="ok" ciphertext={{ size: 19_915, head: "5153454c" }} />);
    expect(html).toContain("3 sealed copies");
    expect(html).toContain("Only these 3 parties can open it.");
    expect(html).toContain("19.4 KB sealed");
    expect(html).toContain("qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k");
    expect(renderToStaticMarkup(<SealedCopies bundleHash={H} state="unreachable" />)).toContain("Couldn&#x27;t reach the testnet just now.");
  });

  it("K3 is an ordered list with a word for every status", () => {
    const html = renderToStaticMarkup(<EvidenceTimeline steps={[{ id: "a", title: "Anchored", status: "pass" }, { id: "b", title: "Payment", status: "unknown" }, { id: "c", title: "Mandate", status: "sealed" }]} />);
    expect(html).toContain("<ol");
    expect(html).toContain("Passed");
    expect(html).toContain("Couldn&#x27;t check");
    expect(html).toContain("Sealed");
  });

  it("status always has a word as well as a colour", () => {
    for (const s of ["pass", "fail", "warn", "unknown", "checking"] as const) expect(renderToStaticMarkup(<StatusTag status={s} />)).toMatch(/Passed|Failed|Warning|Couldn&#x27;t check|Checking…/);
  });
});

describe("hashes", () => {
  it("are shown in full in groups of four, or shortened only for a label", () => {
    expect(hashGroups("0xC01d232314eF79E4dA7696B624F1AFaF47dBD182").join(" ")).toBe("0x C01d 2323 14eF 79E4 dA76 96B6 24F1 AFaF 47dB D182");
    expect(shortHash(H)).toBe("0x 2d5a c505 … 4eb4");
    expect(renderToStaticMarkup(<Hash value={H} />)).toContain("0x 2d5a c505 1073 57ea");
  });
});

describe("mandate form", () => {
  it("puts each mistake under its field with the signing step's own sentence", () => {
    expect(checkMandateForm({ agent: "0x12", max: "0", category: "Food!", shops: [] })).toEqual({
      agent: "The agent's address must be a 0x address.",
      max: "The amount must be more than zero.",
      category: "The category can use lowercase letters, numbers and dashes, up to 32 characters.",
      shops: "Add at least one approved shop.",
    });
    expect(checkMandateForm({ agent: "0x703275c6B27D08a9f10F84516C4cd9Ae786b84C8", max: "1.5", category: "groceries", shops: ["0x41db71e7efa4ad43b4328df7d544106a9ec002ea"] })).toEqual({});
    expect(checkMandateForm({ agent: "0x703275c6B27D08a9f10F84516C4cd9Ae786b84C8", max: "abc", category: "groceries", shops: ["x"] }).max).toBe("Enter an amount in QOR, such as 1 or 0.5 (up to six decimals).");
  });
});
