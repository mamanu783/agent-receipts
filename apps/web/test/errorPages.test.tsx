import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AddressFull } from "../src/ui/AddressFull";
import { CrashPage } from "../src/ui/CrashPage";
import { NotFound } from "../src/ui/NotFound";
import { Notice } from "../src/ui/Notice";
import { TryAgain } from "../src/ui/TryAgain";

describe("error pages", () => {
  it("the crash page shows a plain message and no stack trace or error text", () => {
    const page = new CrashPage({ children: "all fine" });
    expect(page.render()).toBe("all fine");
    page.state = CrashPage.getDerivedStateFromError();
    const html = renderToStaticMarkup(page.render() as ReactElement);
    expect(html).toContain("Something went wrong");
    expect(html).toContain("Nothing was sent to the testnet");
    expect(html).not.toMatch(/at \w+ \(|\.tsx?:\d+|Error:/);
  });

  it("the 404 page says so and links back to the start", () => {
    const html = renderToStaticMarkup(<MemoryRouter><NotFound /></MemoryRouter>);
    expect(html).toContain("Page not found");
    expect(html).toContain('href="/"');
  });

  it("the testnet-isn't-answering message offers Try again", () => {
    const html = renderToStaticMarkup(<TryAgain onRetry={() => {}} />);
    expect(html).toContain("The testnet isn&#x27;t answering");
    expect(html).toContain("Try again");
  });

  it("a refusal is announced as an alert and a status as a status", () => {
    expect(renderToStaticMarkup(<Notice tone="error">x</Notice>)).toContain('role="alert"');
    expect(renderToStaticMarkup(<Notice tone="info">x</Notice>)).toContain('role="status"');
  });

  it("an address is shown in full, in groups of four", () => {
    const html = renderToStaticMarkup(<AddressFull address="0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B" />);
    expect(html).toContain("0x 2c4B B95E 77Ab F967 2bB9 4e40 6cDc CaDE 68F8 E35B");
    expect(renderToStaticMarkup(<AddressFull address="qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k" />)).toContain("qor1 939m jhnh 40uk w2ae");
  });
});
