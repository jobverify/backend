(() => {
  "use strict";
  const content = document.querySelector("[data-process-content]");
  if (
    !content ||
    typeof HTMLDialogElement === "undefined" ||
    typeof HTMLDialogElement.prototype.showModal !== "function"
  )
    return;
  const dialog = document.createElement("dialog");
  dialog.className = "process-dialog";
  dialog.setAttribute("aria-labelledby", "process-title");
  document.body.append(dialog);
  dialog.append(content);
  let opener = null;
  content
    .querySelectorAll("[data-process-close], [data-process-return]")
    .forEach((el) => {
      el.hidden = false;
    });
  document.querySelectorAll("[data-process-open]").forEach((link) => {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", (event) => {
      event.preventDefault();
      opener = link;
      dialog.showModal();
      content.querySelector("h2").focus();
    });
  });
  content
    .querySelectorAll("[data-process-close]")
    .forEach((button) =>
      button.addEventListener("click", () => dialog.close()),
    );
  dialog.addEventListener("close", () => opener?.focus());
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  });
})();
