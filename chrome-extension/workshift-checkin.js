// Shared Workshift check-in shortcut. Loaded as a content script on Helpdesk (definitions only,
// nothing runs on page load) and injected by background.js into the Workshift tab it opens.
// It only clicks the featured shift's Check-in button so Helpdesk opens its own confirmation
// dialog; the user confirms the check-in there. Helpdesk owns eligibility.
globalThis.TsWorkshiftCheckin = (() => {
  const WORKSHIFT_PATH = "/workshift";
  const isWorkshiftPage = () => location.origin === "https://helpdesk.avada.net" &&
    location.pathname.replace(/\/+$/, "") === WORKSHIFT_PATH;

  // Returns "dialog" | "clicked" | "disabled" | "ambiguous" | null (button not rendered yet).
  function tryOpen() {
    if (document.querySelector('[role="dialog"], dialog[open]')) return "dialog";
    // Only the featured shift groups its action with “Báo cáo ca”. The weekly
    // calendar can contain other Check-in buttons for different shifts.
    const candidates = [...document.querySelectorAll("button")].filter(button =>
      button.textContent.trim() === "Check-in" && button.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      [...button.parentElement.children].some(sibling =>
        sibling.matches("button") && sibling.textContent.trim() === "Báo cáo ca"));
    if (!candidates.length) return null;
    if (candidates.length > 1) return "ambiguous";
    if (candidates[0].matches(':disabled, [aria-disabled="true"]') || candidates[0].closest('[inert], [aria-hidden="true"]')) return "disabled";
    candidates[0].click();
    return "clicked";
  }

  // Waits up to timeoutMs for the featured button, clicks it at most once.
  // Resolves "dialog" | "clicked" | "disabled" | "ambiguous" | "not-found" | "not-workshift".
  function openDialog(timeoutMs = 8_000) {
    if (!isWorkshiftPage()) return Promise.resolve("not-workshift");
    const first = tryOpen();
    if (first) return Promise.resolve(first);
    return new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (!isWorkshiftPage()) return finish("not-workshift");
        const result = tryOpen();
        if (result) finish(result);
      });
      function finish(result) {
        observer.disconnect();
        clearTimeout(timer);
        window.removeEventListener("pagehide", onHide);
        resolve(result);
      }
      const onHide = () => finish("not-found");
      const timer = setTimeout(() => finish("not-found"), timeoutMs);
      window.addEventListener("pagehide", onHide, { once: true });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  }

  return { isWorkshiftPage, openDialog };
})();
