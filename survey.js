"use strict";

const copy = {
  zh: {
    title: "图像焦点转换评测", description: "原图上的标记是目标焦点。请综合比较两张结果的<strong>画面质量</strong>、<strong>焦点控制准确性</strong>和<strong>与原图的颜色一致性</strong>，选出更好的一张；如果两张表现接近，可选「差不多」。请忽略两张图散景模糊程度的轻微差异。",
    question: "你更喜欢哪个结果？", minimum: "答完至少 6 题后可提交。", chooseA: "选择 A", chooseB: "选择 B", chooseTie: "差不多",
    previous: "上一张", next: "下一张", submit: "提交", restart: "再填一份", reference: "原图 · 目标焦点",
    imageA: "结果 A", imageB: "结果 B", sending: "正在提交…", done: "已提交，感谢参与！",
    error: "未能确认提交。答案仍在本机，可以重试。", setup: "问卷尚未连接到收集表。",
    loading: "正在加载图片…", imageError: "图片加载失败，请刷新页面重试。",
    progress: (i, n, answered) => `第 ${i} / ${n} 张 · 已答 ${answered}`,
  },
  en: {
    title: "Image Refocusing Study", description: "The marker on the original image shows the intended focus point. Compare the two results for <strong>overall image quality</strong>, <strong>focus accuracy</strong>, and <strong>color consistency with the original image</strong>. Choose the better result or select “About the same” if they are comparable. Ignore slight differences in bokeh strength.",
    question: "Which result do you prefer?", minimum: "Answer at least 6 questions to submit.", chooseA: "Choose A", chooseB: "Choose B", chooseTie: "About the same",
    previous: "Previous", next: "Next", submit: "Submit", restart: "Start another response", reference: "Original · Target focus",
    imageA: "Result A", imageB: "Result B", sending: "Submitting…", done: "Response recorded. Thank you!",
    error: "Submission could not be confirmed. Your answers are saved on this device. Please retry.",
    setup: "The response sheet has not been connected.",
    loading: "Loading images…", imageError: "An image failed to load. Refresh the page to retry.",
    progress: (i, n, answered) => `Image ${i} / ${n} · ${answered} answered`,
  },
};

const stimuli = window.STIMULI;
const baselines = ["AnyBokeh", "FlashReFocus", "Genfocus", "DRBNet_BokehMe_v2"];
const minimumAnswers = 6;
const key = "web-refocus-study-v1";
const el = id => document.getElementById(id);
const radios = [...document.querySelectorAll('input[name="choice"]')];
const pictures = ["reference", "imageA", "imageB"].map(el);
let message = "", busy = false, imageStatus = "loading", imageToken = 0;

function shuffle(items) {
  const order = [...items];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function newSession() {
  const assignments = shuffle(stimuli.map((_, i) => baselines[i % baselines.length]));
  return {
    id: crypto.randomUUID(), language: "zh", index: 0, submitted: false,
    trials: shuffle(stimuli).map(({id}, i) => {
      const pair = shuffle(["ours", assignments[i]]);
      return {scene: id, a: pair[0], b: pair[1], choice: null};
    }),
  };
}

function loadSession() {
  try { return JSON.parse(localStorage.getItem(key)) || newSession(); }
  catch { return newSession(); }
}

let state = loadSession();
function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); }
  catch { /* The in-memory session still works when storage is unavailable. */ }
}
save();

function render() {
  const t = copy[state.language];
  const current = state.trials[state.index];
  const total = state.trials.length;
  const answered = state.trials.filter(trial => trial.choice).length;
  const canChoose = imageStatus === "" && !busy && !state.submitted;
  document.documentElement.lang = state.language === "zh" ? "zh-CN" : "en";
  document.title = t.title;
  el("language").textContent = state.language === "zh" ? "English" : "中文";
  el("language").lang = state.language === "zh" ? "en" : "zh-CN";
  el("description").innerHTML = t.description;
  for (const id of ["title", "question", "chooseA", "chooseB", "chooseTie", "previous", "next", "submit", "restart", "referenceLabel"]) {
    el(id).textContent = id === "referenceLabel" ? t.reference : t[id];
  }
  [pictures[0].alt, pictures[1].alt, pictures[2].alt] = [t.reference, t.imageA, t.imageB];
  el("progress").textContent = t.progress(state.index + 1, total, answered);
  el("bar").max = total;
  el("bar").value = answered;
  el("bar").setAttribute("aria-label", el("progress").textContent);
  for (const radio of radios) {
    radio.checked = current.choice === radio.value;
    radio.disabled = !canChoose;
  }
  el("previous").disabled = state.index === 0 || busy || state.submitted;
  el("next").disabled = !canChoose || !current.choice || state.index === total - 1;
  el("restart").hidden = !state.submitted;
  el("submit").hidden = state.submitted;
  el("submit").disabled = busy || state.submitted || answered < minimumAnswers;
  el("status").textContent = t[state.submitted ? "done" : message || imageStatus || (answered < minimumAnswers ? "minimum" : "")] || "";
}

async function showTrial() {
  const token = ++imageToken;
  const trial = state.trials[state.index];
  const scene = stimuli.find(item => item.id === trial.scene);
  imageStatus = "loading";
  message = "";
  render();
  try {
    await Promise.all([scene.reference, scene[trial.a], scene[trial.b]].map((src, i) => {
      pictures[i].src = src;
      return pictures[i].decode();
    }));
    if (token !== imageToken) return;
    imageStatus = "";
  } catch {
    if (token !== imageToken) return;
    imageStatus = "imageError";
  }
  render();
}

el("language").onclick = () => {
  state.language = state.language === "zh" ? "en" : "zh";
  save();
  render();
};
for (const radio of radios) radio.onchange = () => {
  state.trials[state.index].choice = radio.value;
  save();
  render();
};
el("previous").onclick = () => { state.index--; save(); showTrial(); };
el("next").onclick = () => { state.index++; save(); showTrial(); };

el("restart").onclick = () => {
  if (!state.submitted) return;
  const language = state.language;
  state = newSession();
  state.language = language;
  save();
  showTrial();
};

el("submit").onclick = async () => {
  const trials = state.trials.filter(trial => trial.choice);
  if (busy || state.submitted || trials.length < minimumAnswers) return;
  if (!window.SURVEY_ENDPOINT) { message = "setup"; render(); return; }
  busy = true;
  message = "sending";
  render();
  try {
    const response = await fetch(window.SURVEY_ENDPOINT, {
      method: "POST", credentials: "omit",
      headers: {"Content-Type": "text/plain;charset=UTF-8"},
      body: JSON.stringify({id: state.id, language: state.language, trials}),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok || !(await response.json()).ok) throw new Error("Unconfirmed");
    state.submitted = true;
    save();
  } catch {
    message = "error";
  } finally {
    busy = false;
    render();
  }
};
showTrial();
