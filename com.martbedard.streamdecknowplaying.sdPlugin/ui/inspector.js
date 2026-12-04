window.connectElgatoStreamDeckSocket = (port, uuid, event, info, actionInfo) => {
  const { action, context, payload } = JSON.parse(actionInfo);
  const primary = action.endsWith(".primary");
  document.querySelector(primary ? "#companion" : "#primary").remove();
  document.querySelector(primary ? "#primary" : "#companion").hidden = false;
  const form = document.querySelector("fieldset");
  const fields = [...form.querySelectorAll("[name]")];
  const defaults = Object.fromEntries(fields.map(field => [field.name, field.type === "checkbox" ? field.checked : field.value]));
  let settings = { ...payload?.settings };

  function showSettings() {
    for (const field of fields) {
      const fallback = defaults[field.name];
      const value = settings[field.name];
      if (field.type === "checkbox") field.checked = typeof value === "boolean" ? value : fallback;
      else if (field.name === "seekStep") field.value = [...field.options].some(option => option.value === String(value)) ? String(value) : fallback;
      else field.value = typeof value === "string" ? value : fallback;
    }
  }

  showSettings();
  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ event, uuid }));
    form.disabled = false;
  });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.event !== "didReceiveSettings" || message.context !== context) return;
    settings = { ...message.payload.settings };
    showSettings();
  });
  socket.addEventListener("close", () => { form.disabled = true; });
  form.addEventListener("change", ({ target: field }) => {
    if (!fields.includes(field) || socket.readyState !== WebSocket.OPEN) return;
    if (!field.validity.valid) {
      field.reportValidity();
      showSettings();
      return;
    }
    settings[field.name] = field.type === "checkbox" ? field.checked : field.name === "seekStep" ? Number(field.value) : field.value.trim();
    // Inspector commands use the socket's registration ID. Incoming settings use the dial's context.
    socket.send(JSON.stringify({ action, context: uuid, event: "setSettings", payload: settings }));
  });
};
