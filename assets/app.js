(() => {
  const person = window.QUESTIONNAIRE_PERSON;
  const config = window.QUESTIONNAIRE_CONFIG || {};
  if (!person) return;

  const form = document.querySelector("#workflow-form");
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

  const timeOptions = [
    "Less than 30 minutes",
    "30–60 minutes",
    "1–3 hours",
    "3–5 hours",
    "More than 5 hours",
  ];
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
      label.innerHTML = `
        <input id="${id}" type="radio" name="${fieldName}" value="${escapeAttribute(option)}" required>
        <span class="option-index">${String.fromCharCode(65 + index)}</span>
        <span class="option-copy">${escapeHtml(option)}</span>
        <span class="option-check" aria-hidden="true">✓</span>`;
      container.append(label);
    });
  };

  function escapeHtml(value) {
    const node = document.createElement("span");
    node.textContent = value;
    return node.innerHTML;
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replaceAll('"', "&quot;");
  }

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
    steps[currentStep].querySelector("legend")?.focus?.();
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

  backButton.addEventListener("click", () => {
    currentStep = Math.max(0, currentStep - 1);
    updateStep();
  });

  form.addEventListener("change", (event) => {
    if (event.target.matches('input[type="radio"]')) errorBox.textContent = "";
  });

  form.addEventListener("input", (event) => {
    if (event.target.matches("[data-answer-comment]")) errorBox.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentStepAnswered()) {
      errorBox.textContent = "Please choose a tool or add a short comment about what you would test.";
      return;
    }

    submitButton.disabled = true;
    submitButton.classList.add("is-loading");
    submitButton.firstChild.textContent = "Sending… ";
    errorBox.textContent = "";

    const data = new FormData(form);
    data.append("subject", `AI workflow questionnaire — ${person.name}`);
    data.append("submitted_at", new Date().toISOString());
    data.append("page_url", window.location.href);

    const endpointReady = /^https:\/\/formspree\.io\/f\/[a-zA-Z0-9]+$/.test(config.formEndpoint || "");
    const localDemo = ["localhost", "127.0.0.1", ""].includes(window.location.hostname);

    try {
      if (!endpointReady && localDemo) {
        const demoPayload = Object.fromEntries(data.entries());
        localStorage.setItem(`questionnaire-demo-${person.token}`, JSON.stringify(demoPayload));
        await new Promise((resolve) => setTimeout(resolve, 450));
      } else if (!endpointReady) {
        throw new Error("This questionnaire has not been connected to its response inbox yet. Please contact the sender.");
      } else {
        const response = await fetch(config.formEndpoint, {
          method: "POST",
          body: data,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          const message = body?.errors?.map((item) => item.message).join(" ") || "The response could not be sent. Please try again.";
          throw new Error(message);
        }
      }

      localStorage.setItem(`questionnaire-sent-${person.token}`, new Date().toISOString());
      form.hidden = true;
      document.querySelector(".progress-head").hidden = true;
      document.querySelector(".progress-track").hidden = true;
      successState.hidden = false;
      successState.focus();
    } catch (error) {
      errorBox.textContent = error instanceof Error ? error.message : "The response could not be sent. Please try again.";
      submitButton.disabled = false;
      submitButton.classList.remove("is-loading");
      submitButton.firstChild.textContent = "Send my answers ";
    }
  });

  updateStep();
})();
