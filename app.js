const SUPABASE_URL = "https://suuaayprqlwattnxpwxi.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN1dWFheXBycWx3YXR0bnhwd3hpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0MTQxOTEsImV4cCI6MjA4ODk5MDE5MX0.wF39SsLQk2PGYygtZDTA_obA5nary7gdt6M1fIWtmHw";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const state = {
  users: [],
  currentUserId: null,
  activeStatus: "all",
  posts: []
};

const refs = {
  registerForm: document.getElementById("registerForm"),
  registerMessage: document.getElementById("registerMessage"),
  currentUserSelect: document.getElementById("currentUserSelect"),
  currentUserHint: document.getElementById("currentUserHint"),
  userCountBadge: document.getElementById("userCountBadge"),
  postForm: document.getElementById("postForm"),
  statusFilter: document.getElementById("statusFilter"),
  postFeed: document.getElementById("postFeed"),
  postMessage: document.getElementById("postMessage"),
  activeStatusBadge: document.getElementById("activeStatusBadge"),
  newPostQuickAction: document.getElementById("newPostQuickAction")
};

function setMessage(element, message, colorVar) {
  element.textContent = message;
  element.style.color = `var(${colorVar})`;
}

function persistCurrentUser() {
  if (state.currentUserId) {
    localStorage.setItem("peerproof_current_user_id", state.currentUserId);
  }
}

function loadPersistedCurrentUser() {
  const value = localStorage.getItem("peerproof_current_user_id");
  if (value) {
    state.currentUserId = value;
  }
}

async function loadUsers() {
  const { data, error } = await supabaseClient
    .from("users")
    .select("id, name, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  state.users = data || [];

  if (!state.currentUserId || !state.users.some((user) => user.id === state.currentUserId)) {
    state.currentUserId = state.users[0]?.id || null;
  }

  persistCurrentUser();
}

async function loadPosts() {
  const { data, error } = await supabaseClient
    .from("posts")
    .select("id, user_id, title, content, created_at, vote_score, status")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  state.posts = data || [];
}

async function refreshData() {
  await Promise.all([loadUsers(), loadPosts()]);
  renderUsers();
  renderPosts();
}

function renderUsers() {
  refs.currentUserSelect.innerHTML = state.users
    .map((user) => `<option value="${user.id}">${user.name}</option>`)
    .join("");

  refs.userCountBadge.textContent = `${state.users.length} User${state.users.length === 1 ? "" : "s"}`;

  if (!state.users.length) {
    refs.currentUserHint.textContent = "Create a user account first.";
    refs.currentUserHint.style.color = "var(--danger)";
    return;
  }

  refs.currentUserSelect.value = state.currentUserId || state.users[0].id;
  const activeUser = state.users.find((user) => user.id === refs.currentUserSelect.value);
  refs.currentUserHint.textContent = `Active account: ${activeUser?.name || "Unknown"}`;
  refs.currentUserHint.style.color = "var(--ok)";
}

function fmtDate(iso) {
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderPosts() {
  const visiblePosts = state.activeStatus === "all"
    ? state.posts
    : state.posts.filter((post) => post.status === state.activeStatus);

  refs.activeStatusBadge.textContent = state.activeStatus === "all"
    ? "All Status"
    : `Status: ${state.activeStatus}`;

  if (!visiblePosts.length) {
    refs.postFeed.innerHTML = "<p class='inline-message'>No posts yet for this filter.</p>";
    return;
  }

  refs.postFeed.innerHTML = "";

  visiblePosts
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .forEach((post) => {
      const author = state.users.find((entry) => entry.id === post.user_id);
      const wrapper = document.createElement("article");
      wrapper.className = "post-card";
      wrapper.innerHTML = `
        <h3>${post.title}</h3>
        <p>${post.content}</p>
        <div class="post-meta">
          <span>user: ${author?.name || "Unknown"}</span>
          <span>created_at: ${fmtDate(post.created_at)}</span>
          <span>status: ${post.status}</span>
        </div>
        <div class="vote-row">
          <button class="vote-btn" data-type="up" data-postid="${post.id}">▲</button>
          <button class="vote-btn" data-type="down" data-postid="${post.id}">▼</button>
          <strong>vote_score: <span>${post.vote_score}</span></strong>
        </div>
      `;
      refs.postFeed.append(wrapper);
    });
}

async function handleRegister(event) {
  event.preventDefault();
  const form = new FormData(refs.registerForm);
  const payload = {
    name: String(form.get("name") || "").trim(),
    password: String(form.get("password") || "")
  };

  if (!payload.name || payload.password.length < 8) {
    setMessage(refs.registerMessage, "Please enter a name and 8+ character password.", "--danger");
    return;
  }

  const { data, error } = await supabaseClient.from("users").insert({
    name: payload.name,
    password: payload.password
  }).select("id").single();

  if (error) {
    setMessage(refs.registerMessage, error.message, "--danger");
    return;
  }

  state.currentUserId = data?.id || null;
  await loadUsers();
  renderUsers();

  setMessage(refs.registerMessage, "User registered and selected as active account.", "--ok");
  refs.registerForm.reset();
}

async function handlePostSubmit(event) {
  event.preventDefault();
  const form = new FormData(refs.postForm);
  const title = String(form.get("title") || "").trim();
  const content = String(form.get("content") || "").trim();
  const status = String(form.get("status") || "active");

  if (!title || !content) {
    setMessage(refs.postMessage, "Title and content are required.", "--danger");
    return;
  }

  if (!state.currentUserId) {
    setMessage(refs.postMessage, "Select or create a user before posting.", "--danger");
    return;
  }

  const { error } = await supabaseClient.from("posts").insert({
    user_id: state.currentUserId,
    title,
    content,
    status
  });

  if (error) {
    setMessage(refs.postMessage, error.message, "--danger");
    return;
  }

  setMessage(refs.postMessage, "Post published to Supabase.", "--ok");
  refs.postForm.reset();
  await loadPosts();
  renderPosts();
}

async function handleVoteClick(event) {
  const button = event.target.closest("button.vote-btn");
  if (!button) {
    return;
  }

  const postId = button.dataset.postid;
  const voteType = button.dataset.type;
  const post = state.posts.find((entry) => entry.id === postId);
  if (!post) {
    return;
  }

  if (!state.currentUserId) {
    setMessage(refs.postMessage, "Select or create a user before voting.", "--danger");
    return;
  }

  const { error } = await supabaseClient
    .from("votes")
    .upsert({
      post_id: postId,
      vote_type: voteType,
      user_id: state.currentUserId
    }, {
      onConflict: "post_id,user_id"
    });

  if (error) {
    setMessage(refs.postMessage, error.message, "--danger");
    return;
  }

  const { error: recalcError } = await supabaseClient.rpc("recalculate_post_vote_score", {
    target_post_id: postId
  });

  if (recalcError) {
    setMessage(refs.postMessage, recalcError.message, "--danger");
    return;
  }

  await loadPosts();
  renderPosts();
}

function bindEvents() {
  refs.registerForm.addEventListener("submit", (event) => {
    handleRegister(event).catch((error) => {
      setMessage(refs.registerMessage, error.message || "Registration failed.", "--danger");
    });
  });

  refs.postForm.addEventListener("submit", (event) => {
    handlePostSubmit(event).catch((error) => {
      setMessage(refs.postMessage, error.message || "Failed to publish post.", "--danger");
    });
  });

  refs.postFeed.addEventListener("click", (event) => {
    handleVoteClick(event).catch((error) => {
      setMessage(refs.postMessage, error.message || "Vote failed.", "--danger");
    });
  });

  refs.currentUserSelect.addEventListener("change", (event) => {
    state.currentUserId = event.target.value || null;
    persistCurrentUser();
    renderUsers();
  });

  refs.statusFilter.addEventListener("change", (event) => {
    state.activeStatus = event.target.value || "all";
    renderPosts();
  });

  refs.newPostQuickAction.addEventListener("click", () => {
    document.getElementById("postComposer").scrollIntoView({ behavior: "smooth" });
    document.getElementById("postTitle").focus();
  });
}

async function init() {
  loadPersistedCurrentUser();
  bindEvents();

  try {
    await refreshData();
    renderUsers();
    renderPosts();
  } catch (error) {
    setMessage(refs.postMessage, error.message || "Failed to load Supabase data.", "--danger");
  }
}

init();
