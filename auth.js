import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBBl6ofX9AtL5S5_XPaWgO_G1gogPQF2MU",
  authDomain: "mthx-3a192.firebaseapp.com",
  projectId: "mthx-3a192",
  storageBucket: "mthx-3a192.firebasestorage.app",
  messagingSenderId: "1056437864214",
  appId: "1:1056437864214:web:566f5181abebd3f876f237",
  measurementId: "G-VKD0R9J41L"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const EMAIL_STORAGE_KEY = "mthx_email_for_signin";

window.MTHX_AUTH = {
  auth,
  db,
  currentUser: null,
  remoteState: null,

  async pullState(uid) {
    const ref = doc(db, "users", uid);
    const snap = await getDoc(ref);
    return snap.exists() ? snap.data() : null;
  },

  async pushState(uid, partial) {
    const ref = doc(db, "users", uid);
    await setDoc(ref, partial, { merge: true });
  },

  async logout() {
    await signOut(auth);
  }
};

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const googleBtn = document.getElementById("googleBtn");
const magicForm = document.getElementById("magicForm");
const emailInput = document.getElementById("emailInput");
const loginError = document.getElementById("loginError");
const magicStatus = document.getElementById("magicStatus");

function setError(msg) {
  if (loginError) loginError.textContent = msg || "";
}

googleBtn.addEventListener("click", async () => {
  setError("");
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (e) {
    if (e.code === "auth/popup-blocked") {
      setError("Браузер заблокировал всплывающее окно. Разреши popup для сайта.");
    } else if (e.code === "auth/popup-closed-by-user") {
      setError("");
    } else if (e.code === "auth/unauthorized-domain") {
      setError("Домен не добавлен в Firebase → Authentication → Settings → Authorized domains.");
    } else {
      setError("Ошибка входа через Google: " + (e.message || e.code));
    }
  }
});

magicForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  setError("");
  if (magicStatus) {
    magicStatus.classList.add("hidden");
    magicStatus.classList.remove("success");
  }

  const email = emailInput.value.trim();
  if (!email) return;

  const actionCodeSettings = {
    url: window.location.origin + window.location.pathname,
    handleCodeInApp: true
  };

  try {
    await sendSignInLinkToEmail(auth, email, actionCodeSettings);
    localStorage.setItem(EMAIL_STORAGE_KEY, email);
    if (magicStatus) {
      magicStatus.textContent = "ССЫЛКА ОТПРАВЛЕНА НА " + email.toUpperCase() + ". ПРОВЕРЬ ПОЧТУ.";
      magicStatus.classList.remove("hidden");
      magicStatus.classList.add("success");
    }
  } catch (e) {
    if (e.code === "auth/unauthorized-domain") {
      setError("Домен не добавлен в Authorized domains в Firebase.");
    } else if (e.code === "auth/unauthorized-continue-uri") {
      setError("URL возврата не разрешён в Firebase Authentication.");
    } else {
      setError("Не удалось отправить ссылку: " + (e.message || e.code));
    }
  }
});

async function completeMagicLinkIfNeeded() {
  if (!isSignInWithEmailLink(auth, window.location.href)) return;

  let email = localStorage.getItem(EMAIL_STORAGE_KEY);
  if (!email) {
    email = window.prompt("Введите email, на который была отправлена ссылка:");
    if (!email) return;
  }

  try {
    await signInWithEmailLink(auth, email, window.location.href);
    localStorage.removeItem(EMAIL_STORAGE_KEY);
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch (e) {
    setError("Ссылка устарела или уже использована: " + (e.message || e.code));
  }
}

completeMagicLinkIfNeeded();

function notifyAuth(isLoggedIn, user, remote) {
  if (typeof window.MTHX_ON_AUTH === "function") {
    window.MTHX_ON_AUTH(isLoggedIn, user, remote);
  } else {
    window._pendingAuthCall = [isLoggedIn, user, remote];
  }
}

onAuthStateChanged(auth, async (user) => {
  window.MTHX_AUTH.currentUser = user;

  if (!user) {
    window.MTHX_AUTH.remoteState = null;
    notifyAuth(false, null, null);
    return;
  }

  let remote = null;
  try {
    remote = await window.MTHX_AUTH.pullState(user.uid);
    if (!remote) {
      await window.MTHX_AUTH.pushState(user.uid, {
        email: user.email || "",
        createdAt: new Date().toISOString()
      });
      remote = { email: user.email || "" };
    }
  } catch (e) {
    console.warn("Firestore недоступен, работаем локально:", e);
  }

  window.MTHX_AUTH.remoteState = remote;
  notifyAuth(true, user, remote);
});