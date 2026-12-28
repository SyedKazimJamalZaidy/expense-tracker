const STORAGE_KEY = "personal-expense-tracker-expenses";

const form = document.querySelector("#expense-form");
const descriptionInput = document.querySelector("#description");
const amountInput = document.querySelector("#amount");
const categoryInput = document.querySelector("#category");
const dateInput = document.querySelector("#date");
const expenseList = document.querySelector("#expense-list");
const totalSpending = document.querySelector("#total-spending");
const emptyState = document.querySelector("#empty-state");
const expenseCount = document.querySelector("#expense-count");

const currencyFormatter = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

let expenses = loadExpenses();

dateInput.value = getLocalDate();
renderExpenses();

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const description = descriptionInput.value.trim();
  const amount = Number(amountInput.value);
  const category = categoryInput.value;
  const date = dateInput.value;

  if (!description || !Number.isFinite(amount) || amount <= 0 || !category || !date) {
    return;
  }

  expenses.push({
    id: createId(),
    description,
    amount,
    category,
    date
  });

  saveExpenses();
  renderExpenses();
  form.reset();
  dateInput.value = getLocalDate();
  descriptionInput.focus();
});

expenseList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-id]");
  if (!button) {
    return;
  }

  expenses = expenses.filter((expense) => expense.id !== button.dataset.deleteId);
  saveExpenses();
  renderExpenses();
});

function loadExpenses() {
  const savedExpenses = localStorage.getItem(STORAGE_KEY);
  if (!savedExpenses) {
    return [];
  }

  try {
    const parsedExpenses = JSON.parse(savedExpenses);
    if (!Array.isArray(parsedExpenses)) {
      throw new Error("Saved expenses must be a list.");
    }

    return parsedExpenses.filter(isValidExpense);
  } catch (error) {
    console.error("Could not read saved expenses from localStorage.", error);
    return [];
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

function saveExpenses() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
  } catch (error) {
    console.error("Could not save expenses to localStorage.", error);
    window.alert("Your changes could not be saved in this browser. Check your available storage and try again.");
  }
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

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
