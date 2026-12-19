// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import LoginForm from "@/components/LoginForm";
import Workspace from "@/components/Workspace";
import { analysis } from "./fixtures/data";

/**
 * Smoke + accessibility tests: render real screens in jsdom, drive the main user flow with the
 * API mocked, and run axe-core on every screen. Colour contrast is skipped because jsdom has no layout.
 */
async function expectNoA11yViolations(container: HTMLElement) {
  const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary).toEqual([]);
}

beforeAll(() => {
  // Browser APIs that jsdom does not implement but charts and layout code expect.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.requestAnimationFrame ??= (cb) => setTimeout(() => cb(0), 0) as unknown as number;
});

beforeEach(() => {
  // The first-run tour has its own test below; mark it done so it does not cover the flow under test.
  localStorage.setItem("yearwise-tour-done-v1", "1");
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("sign-in screen", () => {
  it("has no axe violations and fills the demo credentials", async () => {
    const { container } = render(<LoginForm demoEmail="demo@yearwise.app" demoPassword="Review2026!" />);
    await expectNoA11yViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "Fill demo credentials" }));
    expect(screen.getByLabelText("Email")).toHaveProperty("value", "demo@yearwise.app");
  });

  it("announces a failed sign-in as an alert", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "Email or password is incorrect." }, { status: 401 })),
    );
    render(<LoginForm demoEmail="d@x.y" demoPassword="p" />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.c" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/incorrect/);
  });
});

describe("workspace flow (smoke test)", () => {
  it("loads sample data, analyses it and shows cited insights, accessibly at each step", async () => {
    const fetchMock = vi.fn(async () => Response.json({ analysis }));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<Workspace user="demo@yearwise.app" />);

    // Locked steps cannot be opened before an analysis exists.
    expect(screen.getByRole("button", { name: "Insights" })).toHaveProperty("disabled", true);
    await expectNoA11yViolations(container);

    fireEvent.click(screen.getByRole("button", { name: "Load a sample year" }));
    expect(await screen.findByRole("table", { name: "Evidence records" })).toBeTruthy();
    await expectNoA11yViolations(container);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Analyse my year/ }));
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/analyze", expect.objectContaining({ method: "POST" }));
    expect(await screen.findByRole("heading", { level: 1, name: analysis.headline })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Running lifts mood" })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Loading dashboard…")).toBeNull());
    await expectNoA11yViolations(container);
  });

  it("shows API errors in an alert region", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "The AI quota is busy, please retry in a minute." }, { status: 429 })),
    );
    render(<Workspace user="demo@yearwise.app" />);
    fireEvent.click(screen.getByRole("button", { name: "Load a sample year" }));
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: /Analyse my year/ }));
    });
    expect((await screen.findByRole("alert")).textContent).toMatch(/quota/);
  });
});

describe("first-run tour", () => {
  it("opens on first visit as an accessible dialog, steps through and closes with Escape", async () => {
    localStorage.removeItem("yearwise-tour-done-v1");
    localStorage.setItem("yearwise-profile-v1", "# Gaurav Karmakar\nRole: student");
    const { container } = render(<Workspace user="demo@yearwise.app" />);
    const dialog = await screen.findByRole("dialog", { name: "Welcome, Gaurav" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByText("1 of 6")).toBeTruthy();
    expect(screen.getByText(/Hey Gaurav/)).toBeTruthy();
    await expectNoA11yViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("2 of 6")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("yearwise-tour-done-v1")).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Open tutorial" }));
    expect(screen.getByRole("dialog", { name: "Welcome, Gaurav" })).toBeTruthy();
  });
});
