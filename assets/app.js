(() => {
  const config = window.QUESTIONNAIRE_CONFIG || {};
  const requiredState = document.querySelector("#link-required");
  const personalState = document.querySelector("#personal-questionnaire");

  const decodePayload = () => {
    try {
      const encoded = new URLSearchParams(window.location.hash.slice(1)).get("p");
      if (!encoded) return null;
      const base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
      const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
      const person = JSON.parse(new TextDecoder().decode(bytes));
      const valid = person
        && typeof person.token === "string"
        && typeof person.name === "string"
        && typeof person.firstName === "string"
        && typeof person.role === "string"
        && typeof person.projects === "string"
        && Array.isArray(person.frictions)
        && person.frictions.length >= 3
        && Array.isArray(person.prototypes)
        && person.prototypes.length === 3;
      return valid ? person : null;
    } catch {
      return null;
    }
  };

  const person = decodePayload();
  if (!person) return;

  requiredState.hidden = true;
  personalState.hidden = false;
  document.title = `Quick workflow check-in — ${person.firstName}`;
  document.querySelector("[data-first-name]").textContent = person.firstName;
  document.querySelector("[data-role]").textContent = person.role;
  document.querySelector("[data-projects]").textContent = person.projects;
  document.querySelector("[data-success-name]").textContent = person.firstName;

  const form = document.querySelector("#workflow-form");
  form.elements.person.value = person.name;
  form.elements.role.value = person.role;
  form.elements.projects.value = person.projects;
  form.elements.person_token.value = person.token;

  const steps = [...document.querySelectorAll(".form-step")];
  const nextButton = document.querySelector("#next-button");
  const backButton = document.querySelector("#back-button");
  const submitButton = document.querySelector("#submit-button");
  const errorBox = document.querySelector("#form-error");
  const progressBar = document.querySelector("#progress-bar");
  const progressPercent = document.querySelector("#progress-percent");
  const stepLabel = document.querySelector("#step-label");
  const successState = document.querySelector("#success-state");
  let currentStep = 0;

  const timeOptions = ["Less than 30 minutes", "30–60 minutes", "1–3 hours", "3–5 hours", "More than 5 hours"];
  const blockerOptions = [
    "The brief or expected output is unclear",
    "Source files, context or information are hard to find",
    "There are too many feedback rounds or changing decisions",
    "The work involves repetitive manual formatting or upload steps",
    "I am often waiting for access, approval or another person",
    "Something else",
  ];

  const renderOptions = (containerId, fieldName, options) => {
    const container = document.querySelector(`#${containerId}`);
    options.forEach((option, index) => {
      const id = `${fieldName}-${index}`;
      const label = document.createElement("label");
      label.className = "option-card";
      label.htmlFor = id;
      const input = document.createElement("input");
      input.id = id;
      input.type = "radio";
      input.name = fieldName;
      input.value = option;
      input.required = true;
      const letter = document.createElement("span");
      letter.className = "option-index";
      letter.textContent = String.fromCharCode(65 + index);
      const copy = document.createElement("span");
      copy.className = "option-copy";
      copy.textContent = option;
      const check = document.createElement("span");
      check.className = "option-check";
      check.setAttribute("aria-hidden", "true");
      check.textContent = "✓";
      label.append(input, letter, copy, check);
      container.append(label);
    });
  };

  renderOptions("friction-options", "biggest_friction", person.frictions);
  renderOptions("time-options", "weekly_time", timeOptions);
  renderOptions("blocker-options", "main_blocker", blockerOptions);
  renderOptions("prototype-options", "preferred_prototype", person.prototypes);

  const updateStep = () => {
    steps.forEach((step, index) => step.classList.toggle("is-active", index === currentStep));
    const percent = Math.round(((currentStep + 1) / steps.length) * 100);
    progressBar.style.width = `${percent}%`;
    progressPercent.textContent = `${percent}%`;
    stepLabel.textContent = `Question ${currentStep + 1} of ${steps.length}`;
    backButton.hidden = currentStep === 0;
    nextButton.hidden = currentStep === steps.length - 1;
    submitButton.hidden = currentStep !== steps.length - 1;
    errorBox.textContent = "";
  };

  const currentSelection = () => steps[currentStep].querySelector('input[type="radio"]:checked');
  const currentComment = () => steps[currentStep].querySelector("[data-answer-comment]")?.value.trim();
  const currentStepAnswered = () => Boolean(currentSelection() || currentComment());
  nextButton.addEventListener("click", () => {
    if (!currentStepAnswered()) {
      errorBox.textContent = "Please choose the closest answer or add a short comment before continuing.";
      return;
    }
    currentStep += 1;
    updateStep();
    document.querySelector(".questionnaire-card").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  backButton.addEventListener("click", () => { currentStep = Math.max(0, currentStep - 1); updateStep(); });
  form.addEventListener("change", (event) => { if (event.target.matches('input[type="radio"]')) errorBox.textContent = ""; });
  form.addEventListener("input", (event) => { if (event.target.matches("[data-answer-comment]")) errorBox.textContent = ""; });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentStepAnswered()) {
      errorBox.textContent = "Please choose a tool or add a short comment about what you would test.";
      return;
    }
    submitButton.disabled = true;
    submitButton.firstChild.textContent = "Sending… ";
    errorBox.textContent = "";
    const data = new FormData(form);
    data.append("subject", `AI workflow questionnaire — ${person.name}`);
    data.append("submitted_at", new Date().toISOString());
    data.append("page_url", `${window.location.origin}${window.location.pathname}`);
    const endpointReady = /^https:\/\/formspree\.io\/f\/[a-zA-Z0-9]+$/.test(config.formEndpoint || "");
    const localDemo = ["localhost", "127.0.0.1", ""].includes(window.location.hostname);

    try {
      if (!endpointReady && localDemo) {
        localStorage.setItem(`questionnaire-demo-${person.token}`, JSON.stringify(Object.fromEntries(data.entries())));
      } else if (!endpointReady) {
        throw new Error("This questionnaire has not been connected to its response inbox yet. Please contact the sender.");
      } else {
        const response = await fetch(config.formEndpoint, { method: "POST", body: data, headers: { Accept: "application/json" } });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.errors?.map((item) => item.message).join(" ") || "The response could not be sent. Please try again.");
        }
      }
      form.hidden = true;
      document.querySelector(".progress-head").hidden = true;
      document.querySelector(".progress-track").hidden = true;
      successState.hidden = false;
      successState.focus();
    } catch (error) {
      errorBox.textContent = error instanceof Error ? error.message : "The response could not be sent. Please try again.";
      submitButton.disabled = false;
      submitButton.firstChild.textContent = "Send my answers ";
    }
  });

  updateStep();
})();
