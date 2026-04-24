const STORAGE_KEY = "tamam-iptal-requests";

const adminView = document.querySelector("#adminView");
const replyView = document.querySelector("#replyView");
const form = document.querySelector("#requestForm");
const requestText = document.querySelector("#requestText");
const presetQuestions = document.querySelector("#presetQuestions");
const senderName = document.querySelector("#senderName");
const receiverName = document.querySelector("#receiverName");
const emptyLink = document.querySelector("#emptyLink");
const linkBox = document.querySelector("#linkBox");
const shareLink = document.querySelector("#shareLink");
const copyLink = document.querySelector("#copyLink");
const requestsList = document.querySelector("#requestsList");
const clearAll = document.querySelector("#clearAll");
const replyTitle = document.querySelector("#replyTitle");
const replyMeta = document.querySelector("#replyMeta");
const replyEyebrow = document.querySelector("#replyEyebrow");
const replyStatus = document.querySelector("#replyStatus");
const acceptBtn = document.querySelector("#acceptBtn");
const declineBtn = document.querySelector("#declineBtn");
const replyCard = document.querySelector(".reply-card");
const progressFill = document.querySelector("#progressFill");
const replyActions = document.querySelector(".reply-actions");
const USE_API = window.location.protocol !== "file:";

const PRESET_QUESTIONS = [
  "Birlikte gecen zamani 'hikaye' degil 'hayat' yapalim mi?",
  "Kalbimin bu kadar net oldugu yerde sen de benimle ayni yerde misin?",
  "Kolay oldugu icin degil... gercek oldugu icin benimle kalir misin?",
  "Benimle uyanmaya, yorulmaya, gulmeye ve bazen susmaya var misin?",
  "Bana hayir diyebilecegini gercekten dusunuyor musun?",
  "Yok butonuna basmayi denemek ister misin? Basaramayacaksin :)",
  "Bu kadar seyden sonra 'yok' deme ihtimalin var mi sence?",
  "Kalbinin cevabini mi dinleyeceksin yoksa kacan butonu mu?",
  "Dogru butonu bulmak ister misin? Ipucu: He",
  "Valorant'ta baslayan bu hikayenin devam karakteri olur musun?",
  "Birlikte ilk yilbasindan sonra bir asri devirmeye he der misin?",
  "Olmicen dimi?"
];

let activeFlowId = null;

function readRequests() {
  if (USE_API) {
    return [];
  }

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    return stored.map(normalizeFlow);
  } catch {
    return [];
  }
}

function normalizeFlow(item) {
  if (Array.isArray(item.questions) && Array.isArray(item.answers)) {
    return item;
  }

  const question = item.text || item.title || "Soru";
  const answered = item.status === "accepted";

  return {
    id: item.id || createId(),
    title: "Eski soru akisi",
    questions: [question],
    answers: answered ? [{ answer: "He", answeredAt: item.answeredAt || Date.now() }] : [null],
    sender: item.sender || "",
    receiver: item.receiver || "",
    createdAt: item.createdAt || Date.now(),
    answeredAt: item.answeredAt || null,
  };
}

function writeRequests(requests) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
}

async function apiJson(path, options = {}) {
  const response = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...options,
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Bir sey ters gitti.");
  }
  return payload;
}

async function loadFlows() {
  if (!USE_API) {
    return readRequests();
  }
  return apiJson("/api/flows");
}

async function loadFlow(id) {
  if (!USE_API) {
    return readRequests().find((item) => item.id === id);
  }
  return apiJson(`/api/flows/${id}`);
}

async function createFlow(payload) {
  if (!USE_API) {
    const item = {
      id: createId(),
      ...payload,
      answers: Array.from({ length: payload.questions.length }, () => null),
      createdAt: Date.now(),
      answeredAt: null,
    };
    const requests = readRequests();
    writeRequests([item, ...requests]);
    return { ...item, link: requestLink(item.id) };
  }

  return apiJson("/api/flows", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

async function saveAnswer(id, questionIndex) {
  if (!USE_API) {
    const requests = readRequests();
    const next = requests.map((item) => {
      if (item.id !== id) return item;

      const answers = [...item.answers];
      answers[questionIndex] = {
        answer: "He",
        answeredAt: Date.now(),
      };

      return { ...item, answers, answeredAt: Date.now() };
    });
    writeRequests(next);
    return;
  }

  await apiJson(`/api/flows/${id}/answers`, {
    method: "POST",
    body: JSON.stringify({ questionIndex }),
  });
}

async function clearFlows() {
  if (!USE_API) {
    writeRequests([]);
    return;
  }

  await apiJson("/api/flows", { method: "DELETE" });
}

function createId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

function formatDate(value) {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function requestLink(id) {
  const url = new URL(window.location.href);
  url.search = "";
  if (USE_API) {
    url.pathname = `/istek/${id}`;
    url.hash = "";
  } else {
    url.hash = `istek/${id}`;
  }
  return url.toString();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getFlowProgress(flow) {
  const total = flow.questions.length;
  const answered = flow.answers.filter(Boolean).length;
  return { total, answered };
}

async function renderList() {
  const requests = (await loadFlows()).sort((a, b) => b.createdAt - a.createdAt);

  if (!requests.length) {
    requestsList.innerHTML = '<div class="empty-state">Henüz akış oluşturmadın.</div>';
    return;
  }

  requestsList.innerHTML = requests.map((item) => {
    const progress = getFlowProgress(item);
    const complete = progress.answered === progress.total;
    const statusClass = complete ? "accepted" : "";
    const latestAnswer = item.answeredAt ? `Son cevap: ${formatDate(item.answeredAt)}` : "Cevap bekleniyor";

    return `
      <article class="request-item">
        <p class="request-text">${escapeHtml(item.title)}</p>
        <div class="request-details">
          <span class="pill ${statusClass}">${progress.answered}/${progress.total} He</span>
          <span>${escapeHtml(item.receiver || "Sevgilim")}</span>
          <span>${formatDate(item.createdAt)}</span>
          <span>${latestAnswer}</span>
        </div>
        <div class="link-box">
          <input value="${requestLink(item.id)}" readonly aria-label="Paylasim linki">
          <button class="secondary copy-existing" data-id="${item.id}" type="button">Kopyala</button>
        </div>
      </article>
    `;
  }).join("");
}

function showAdmin() {
  adminView.classList.remove("hidden");
  replyView.classList.add("hidden");
  renderList();
}

function showReply(id) {
  activeFlowId = id;
  adminView.classList.add("hidden");
  replyView.classList.remove("hidden");
  replyActions.classList.remove("hidden");
  renderReplyStep();
}

async function renderReplyStep() {
  const flow = await loadFlow(activeFlowId).catch(() => null);

  if (!flow) {
    replyEyebrow.textContent = "Link bulunamadi";
    replyTitle.textContent = "Bu akis artik yok.";
    replyMeta.textContent = "Link hatali olabilir ya da akis silinmis olabilir.";
    replyActions.classList.add("hidden");
    progressFill.style.width = "0%";
    return;
  }

  const currentIndex = flow.answers.findIndex((answer) => !answer);
  const progress = getFlowProgress(flow);
  const percent = Math.round((progress.answered / progress.total) * 100);
  progressFill.style.width = `${percent}%`;
  declineBtn.style.transform = "";

  if (currentIndex === -1) {
    replyEyebrow.textContent = "Hepsi tamam";
    replyTitle.textContent = "Tum cevaplar He oldu.";
    replyMeta.textContent = `${flow.sender || "Biri"} bunu gorunce baya mutlu olacak.`;
    replyStatus.textContent = "Akis bitti.";
    replyActions.classList.add("hidden");
    progressFill.style.width = "100%";
    return;
  }

  replyEyebrow.textContent = `${flow.receiver || "Sana"} soru ${currentIndex + 1}/${flow.questions.length}`;
  replyTitle.textContent = flow.questions[currentIndex];
  replyMeta.textContent = `${flow.sender || "Biri"} senden cevap bekliyor.`;
  replyStatus.textContent = "";

  acceptBtn.onclick = () => answerCurrentQuestion(flow.id, currentIndex);
  declineBtn.onclick = moveDeclineButton;
}

async function answerCurrentQuestion(id, questionIndex) {
  await saveAnswer(id, questionIndex);
  replyStatus.textContent = "Cevap kaydedildi: He.";

  setTimeout(renderReplyStep, 450);
}

function moveDeclineButton() {
  const cardRect = replyCard.getBoundingClientRect();
  const buttonRect = declineBtn.getBoundingClientRect();
  const padding = 18;
  const maxX = Math.max(0, cardRect.width - buttonRect.width - padding * 2);
  const maxY = Math.max(0, cardRect.height - buttonRect.height - padding * 2);
  const x = Math.round(Math.random() * maxX - maxX / 2);
  const y = Math.round(Math.random() * maxY - maxY / 2);

  declineBtn.style.transform = `translate(${x}px, ${y}px) rotate(${Math.random() > 0.5 ? 4 : -4}deg)`;
  replyStatus.textContent = "Yok butonu pek ikna olmus gorunmuyor.";
}

function renderPresetQuestions() {
  presetQuestions.innerHTML = PRESET_QUESTIONS.map((question) => (
    `<button class="preset-choice" type="button">${escapeHtml(question)}</button>`
  )).join("");
}

async function copyText(value) {
  await navigator.clipboard.writeText(value);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const extraQuestion = requestText.value.trim();
  const questions = extraQuestion ? [...PRESET_QUESTIONS, extraQuestion] : [...PRESET_QUESTIONS];

  const item = await createFlow({
    title: "Yilbasi soru akisi",
    questions,
    sender: senderName.value.trim(),
    receiver: receiverName.value.trim(),
  });

  const link = item.link || requestLink(item.id);
  shareLink.value = link;
  emptyLink.classList.add("hidden");
  linkBox.classList.remove("hidden");
  form.reset();
  renderList();
});

copyLink.addEventListener("click", async () => {
  await copyText(shareLink.value);
  copyLink.textContent = "Kopyalandi";
  setTimeout(() => {
    copyLink.textContent = "Kopyala";
  }, 1400);
});

requestsList.addEventListener("click", async (event) => {
  const button = event.target.closest(".copy-existing");
  if (!button) return;

  await copyText(requestLink(button.dataset.id));
  button.textContent = "Kopyalandi";
  setTimeout(() => {
    button.textContent = "Kopyala";
  }, 1400);
});

clearAll.addEventListener("click", async () => {
  if (!confirm("Tum akislar silinsin mi?")) return;
  await clearFlows();
  shareLink.value = "";
  emptyLink.classList.remove("hidden");
  linkBox.classList.add("hidden");
  renderList();
});

presetQuestions.addEventListener("click", (event) => {
  const button = event.target.closest(".preset-choice");
  if (!button) return;
  requestText.value = button.textContent;
  requestText.focus();
});

declineBtn.addEventListener("mouseenter", moveDeclineButton);
declineBtn.addEventListener("focus", moveDeclineButton);
declineBtn.addEventListener("touchstart", (event) => {
  event.preventDefault();
  moveDeclineButton();
});

const pathMatch = window.location.pathname.match(/^\/istek\/([a-zA-Z0-9-]+)$/);
const hashMatch = window.location.hash.match(/^#istek\/([a-zA-Z0-9-]+)$/);
const match = pathMatch || hashMatch;
renderPresetQuestions();
if (match) {
  showReply(match[1]);
} else {
  showAdmin();
}
