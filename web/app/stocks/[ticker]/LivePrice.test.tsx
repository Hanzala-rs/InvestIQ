import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import LivePrice from "./LivePrice";

class FakeSource {
  static last: FakeSource;
  handlers: Record<string, (e: MessageEvent) => void> = {};
  onerror: (() => void) | null = null;
  close = vi.fn();
  constructor(public url: string) {
    FakeSource.last = this;
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    this.handlers[type] = fn;
  }
  emit(type: string, data: unknown) {
    act(() =>
      this.handlers[type](
        new MessageEvent(type, { data: JSON.stringify(data) }),
      ),
    );
  }
}

afterEach(() => vi.unstubAllGlobals());

test("shows the latest tick in PKT with a Mock feed badge", () => {
  vi.stubGlobal("EventSource", FakeSource);
  const { unmount } = render(<LivePrice ticker="HBL" />);
  expect(screen.getByRole("status")).toHaveTextContent("Connecting");
  FakeSource.last.emit("tick", {
    ticker: "HBL",
    ts: "2026-12-20T05:00:00+00:00",
    price: 151.5,
    volume: 10,
    source: "mock",
  });
  expect(FakeSource.last.url).toBe("/api/live/HBL");
  expect(screen.getAllByText(/151\.50 PKR at 10:00:00 PKT/)).toHaveLength(2); // visible + aria-live
  expect(screen.getByText("Mock feed")).toBeInTheDocument();
  unmount();
  expect(FakeSource.last.close).toHaveBeenCalled();
});

test("unavailable event shows a retry button that reconnects", () => {
  vi.stubGlobal("EventSource", FakeSource);
  render(<LivePrice ticker="HBL" />);
  const first = FakeSource.last;
  first.emit("unavailable", {});
  expect(screen.getByRole("alert")).toHaveTextContent(/unavailable/);
  act(() => screen.getByRole("button", { name: "Try again" }).click());
  expect(FakeSource.last).not.toBe(first);
  expect(screen.getByRole("status")).toHaveTextContent("Connecting");
});
