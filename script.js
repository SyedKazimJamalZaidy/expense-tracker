(() => {
  if (window.expenseTrackerInitialized) {
    return;
  }
  window.expenseTrackerInitialized = true;

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const form = document.querySelector("#expense-form");
const descriptionInput = document.querySelector("#description");
const amountInput = document.querySelector("#amount");
const categoryInput = document.querySelector("#category");
const dateInput = document.querySelector("#date");
const expenseList = document.querySelector("#expense-list");
const totalSpending = document.querySelector("#total-spending");
const monthlySpending = document.querySelector("#monthly-spending");
const topCategory = document.querySelector("#top-category");
const topCategoryAmount = document.querySelector("#top-category-amount");
const emptyState = document.querySelector("#empty-state");
const expenseCount = document.querySelector("#expense-count");
const categoryBreakdown = document.querySelector("#category-breakdown");
const analyticsEmpty = document.querySelector("#analytics-empty");
const authStatus = document.querySelector("#auth-status");
const authFeedback = document.querySelector("#auth-feedback");
const authLoadingScreen = document.querySelector("#auth-loading-screen");
const authLoadingMessage = document.querySelector("#auth-loading-message");
const dashboardAuthStatus = document.querySelector("#dashboard-auth-status");
const authView = document.querySelector("#auth-view");
const dashboardView = document.querySelector("#dashboard-view");
const authEmailInput = document.querySelector("#auth-email");
const authPasswordInput = document.querySelector("#auth-password");
const signUpButton = document.querySelector("#sign-up-button");
const logInButton = document.querySelector("#log-in-button");
const logOutButton = document.querySelector("#log-out-button");

const currencyFormatter = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

let expenses = [];
let expenseLoadRequest = 0;

dateInput.value = getLocalDate();
renderExpenses();
checkSession();

signUpButton.addEventListener("click", async () => {
  await signUp(authEmailInput.value.trim(), authPasswordInput.value);
});

logInButton.addEventListener("click", async () => {
  await signIn(authEmailInput.value.trim(), authPasswordInput.value);
});

logOutButton.addEventListener("click", async () => {
  await signOut();
});

async function signUp(email, password) {
  if (!email || !password) {
    setAuthFeedback("Enter your email and password to sign up.", "error");
    return;
  }

  setAuthBusy(true);
  setAuthFeedback("Creating your account...", "pending");
  try {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      console.error("Could not sign up.", error);
      setAuthFeedback(`Sign-up failed: ${error.message}`, "error");
      return;
    }

    setAuthFeedback(
      data.session
        ? "Your account is ready."
        : "Check your email for a confirmation link to complete sign-up.",
      "success"
    );
  } catch (error) {
    console.error("Could not sign up.", error);
    setAuthFeedback("Could not create your account. Please try again.", "error");
  } finally {
    setAuthBusy(false);
  }
}

async function signIn(email, password) {
  if (!email || !password) {
    setAuthFeedback("Enter your email and password to log in.", "error");
    return;
  }

  setAuthFeedback("");
  showAuthLoadingScreen("Logging in...");
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      console.error("Could not log in.", error);
      hideAuthLoadingScreen();
      setAuthFeedback("Could not log in. Check your email and password, then try again.", "error");
      return;
    }

    authLoadingMessage.textContent = "Opening your dashboard...";
    if (data.session?.user) {
      updateAuthUI(data.session.user);
    }
  } catch (error) {
    console.error("Could not log in.", error);
    hideAuthLoadingScreen();
    setAuthFeedback("Could not log in right now. Please try again.", "error");
  }
}

function setAuthFeedback(message, state) {
  authFeedback.textContent = message;
  authFeedback.className = state ? `auth-feedback ${state}` : "auth-feedback";
  authFeedback.hidden = !message;
}

function setAuthBusy(isBusy) {
  signUpButton.disabled = isBusy;
  logInButton.disabled = isBusy;
  authView.setAttribute("aria-busy", String(isBusy));
}

function showAuthLoadingScreen(message) {
  authLoadingMessage.textContent = message;
  authLoadingScreen.hidden = false;
  setAuthBusy(true);
}

function hideAuthLoadingScreen() {
  authLoadingScreen.hidden = true;
  setAuthBusy(false);
}

async function signOut() {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Could not log out.", error);
    }
  } catch (error) {
    console.error("Could not log out.", error);
  }
}

function updateAuthUI(user) {
  const loggedIn = Boolean(user);
  authStatus.textContent = loggedIn ? user.email : "Not logged in";
  dashboardAuthStatus.textContent = loggedIn ? user.email : "";
  authView.hidden = loggedIn;
  dashboardView.hidden = !loggedIn;
  logOutButton.hidden = !loggedIn;
  signUpButton.hidden = loggedIn;
  logInButton.hidden = loggedIn;
  authEmailInput.hidden = loggedIn;
  authPasswordInput.hidden = loggedIn;
  authEmailInput.closest(".auth-field").hidden = loggedIn;
  authPasswordInput.closest(".auth-field").hidden = loggedIn;
}

async function checkSession() {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.error("Could not get the current session.", error);
      updateAuthUI(null);
      expenses = [];
      renderExpenses();
      return;
    }

    const session = data.session;
    const hasSession = Boolean(session?.user);
    updateAuthUI(session?.user || null);
    if (hasSession) {
      await loadExpenses(session);
    } else {
      console.log("Session exists before expense load:", false);
      expenses = [];
      renderExpenses();
    }
  } catch (error) {
    console.error("Could not get the current session.", error);
    updateAuthUI(null);
    expenses = [];
    renderExpenses();
  }
}

supabase.auth.onAuthStateChange((event, session) => {
  updateAuthUI(session?.user || null);

  if (event === "SIGNED_IN" && session?.user) {
    window.setTimeout(() => loadExpenses(), 0);
  } else if (event === "SIGNED_OUT") {
    expenseLoadRequest += 1;
    expenses = [];
    renderExpenses();
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const description = descriptionInput.value.trim();
  const amount = Number(amountInput.value);
  const category = categoryInput.value;
  const date = dateInput.value;

  if (!description || !Number.isFinite(amount) || amount <= 0 || !category || !date) {
    return;
  }

  let user;
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) {
      console.error("Could not check the current session.", sessionError);
      return;
    }
    user = sessionData.session?.user;
  } catch (error) {
    console.error("Could not check the current session.", error);
    return;
  }

  if (!user) {
    window.alert("Please log in before adding an expense.");
    return;
  }

  try {
    const { error } = await supabase
      .from("expenses")
      .insert([{
        description,
        amount,
        category,
        expense_date: date,
        user_id: user.id
      }]);

    if (error) {
      console.error("Could not add expense.", error);
      return;
    }

    await loadExpenses();
    form.reset();
    dateInput.value = getLocalDate();
    descriptionInput.focus();
  } catch (error) {
    console.error("Could not add expense.", error);
  }
});

expenseList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-id]");
  if (!button) {
    return;
  }

  const id = button.dataset.deleteId;

  try {
    const { error } = await supabase
      .from("expenses")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Could not delete expense.", error);
      return;
    }

    expenses = expenses.filter((expense) => expense.id !== id);
    renderExpenses();
  } catch (error) {
    console.error("Could not delete expense.", error);
  }
});

async function loadExpenses(session) {
  const requestId = ++expenseLoadRequest;

  try {
    let activeSession = session;
    if (activeSession === undefined) {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        console.error("Could not check the session before loading expenses.", sessionError);
        return;
      }

      activeSession = sessionData.session;
    }

    const hasSession = Boolean(activeSession?.user);
    console.log("Session exists before expense load:", hasSession);
    if (!hasSession) {
      expenses = [];
      renderExpenses();
      return;
    }

    const { data, error } = await supabase
      .from("expenses")
      .select("*")
      .order("expense_date", { ascending: false });

    if (error) {
      console.error("Could not load expenses.", error);
      return;
    }

    if (requestId !== expenseLoadRequest) {
      return;
    }

    expenses = (data || []).map(mapExpense).filter(isValidExpense);
    renderExpenses();
  } catch (error) {
    console.error("Could not load expenses.", error);
  } finally {
    if (requestId === expenseLoadRequest) {
      hideAuthLoadingScreen();
    }
  }
}

function isValidExpense(expense) {
  return expense !== null
    && typeof expense === "object"
    && typeof expense.id === "string"
    && typeof expense.description === "string"
    && typeof expense.amount === "number"
    && Number.isFinite(expense.amount)
    && typeof expense.category === "string"
    && typeof expense.date === "string";
}

function mapExpense(expense) {
  return {
    id: String(expense.id),
    description: expense.description,
    amount: Number(expense.amount),
    category: expense.category,
    date: expense.expense_date
  };
}

function renderExpenses() {
  expenseList.replaceChildren();

  const sortedExpenses = [...expenses].sort((first, second) => {
    return second.date.localeCompare(first.date) || second.id.localeCompare(first.id);
  });

  for (const expense of sortedExpenses) {
    expenseList.append(createExpenseRow(expense));
  }

  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  totalSpending.textContent = currencyFormatter.format(total);
  emptyState.hidden = expenses.length > 0;
  expenseCount.textContent = `${expenses.length} ${expenses.length === 1 ? "expense" : "expenses"} recorded`;
  renderCategoryBreakdown();
}

function renderCategoryBreakdown() {
  categoryBreakdown.replaceChildren();

  analyticsEmpty.hidden = true;
  const categoryTotals = new Map();
  const currentMonthTotals = new Map();
  const currentMonth = getLocalDate().slice(0, 7);
  let currentMonthSpending = 0;

  for (const expense of expenses) {
    categoryTotals.set(
      expense.category,
      (categoryTotals.get(expense.category) || 0) + expense.amount
    );

    if (expense.date.slice(0, 7) === currentMonth) {
      currentMonthSpending += expense.amount;
      currentMonthTotals.set(
        expense.category,
        (currentMonthTotals.get(expense.category) || 0) + expense.amount
      );
    }
  }

  monthlySpending.textContent = currencyFormatter.format(currentMonthSpending);

  const topCategoryTotals = currentMonthTotals.size > 0 ? currentMonthTotals : categoryTotals;
  let topCategoryEntry = null;
  for (const [category, total] of topCategoryTotals) {
    if (topCategoryEntry === null || total > topCategoryEntry.total) {
      topCategoryEntry = { category, total };
    }
  }

  if (topCategoryEntry) {
    topCategory.textContent = topCategoryEntry.category;
    topCategoryAmount.textContent = `${currencyFormatter.format(topCategoryEntry.total)} ${
      currentMonthTotals.size > 0 ? "this month" : "overall"
    }`;
  } else {
    topCategory.textContent = "—";
    topCategoryAmount.textContent = "No data yet";
  }

  if (expenses.length === 0) {
    analyticsEmpty.hidden = false;
    return;
  }

  for (const [category, total] of [...categoryTotals].sort(([first], [second]) => first.localeCompare(second))) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const amount = document.createElement("strong");

    name.textContent = category;
    amount.textContent = currencyFormatter.format(total);
    item.append(name, amount);
    categoryBreakdown.append(item);
  }
}

function createExpenseRow(expense) {
  const row = document.createElement("tr");
  const descriptionCell = document.createElement("td");
  const categoryCell = document.createElement("td");
  const categoryPill = document.createElement("span");
  const dateCell = document.createElement("td");
  const amountCell = document.createElement("td");
  const actionCell = document.createElement("td");
  const deleteButton = document.createElement("button");

  descriptionCell.className = "expense-description";
  descriptionCell.textContent = expense.description;
  categoryPill.className = "category-pill";
  categoryPill.textContent = expense.category;
  categoryCell.append(categoryPill);
  dateCell.textContent = formatDate(expense.date);
  amountCell.className = "amount-column";
  amountCell.textContent = currencyFormatter.format(expense.amount);
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.dataset.deleteId = expense.id;
  deleteButton.setAttribute("aria-label", `Delete ${expense.description}`);
  deleteButton.textContent = "Delete";
  actionCell.append(deleteButton);
  row.append(descriptionCell, categoryCell, dateCell, amountCell, actionCell);

  return row;
}

function formatDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(year, month - 1, day));
}

function getLocalDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}
})();
