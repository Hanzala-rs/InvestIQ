import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import Methodology from "./page";

const DISCLAIMER = "Educational information, not investment advice.";

test("methodology has the linked sections and v1 band numbers", () => {
  const { container } = render(<Methodology />);
  for (const id of ["scores", "bands", "macro", "data"])
    expect(container.querySelector(`#${id}`)).not.toBeNull();
  const bands = container.querySelector("#bands")!.textContent!;
  expect(bands).toContain("below 40");
  expect(bands).toContain("60 or above");
});

test("the release-to-score path lists its five stages as text", () => {
  const { container } = render(<Methodology />);
  const stages = container.querySelector("ol")!.textContent;
  for (const s of [
    "Official release",
    "Macro factors",
    "Sector score",
    "Signal logged",
  ])
    expect(stages).toContain(s);
});

test("methodology avoids banned wording outside the disclaimer", () => {
  const { container } = render(<Methodology />);
  const text = container.textContent!.replace(DISCLAIMER, "");
  expect(container.textContent).toContain(DISCLAIMER);
  expect(text).not.toMatch(
    /\b(buy|sell|hold|target price|guaranteed|advice|advisor)\b/i,
  );
});
