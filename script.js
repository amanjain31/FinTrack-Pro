var txns = [];
var sym = '₹';
var filter = 'all';
var txnType = 'income';
var activeChart = null;
var loggedIn = null;

function getUsers() {
  return JSON.parse(localStorage.getItem('ft_users') || '{}');
}

function saveUsers(users) {
  localStorage.setItem('ft_users', JSON.stringify(users));
}

function init() {
  if (localStorage.getItem('ft_dark') === '1') document.body.classList.add('dark');

  var session = localStorage.getItem('ft_session');
  if (session) {
    var s = JSON.parse(session);
    var users = getUsers();
    if (users[s.email]) { bootApp(s.email); return; }
  }

  goTo('register');
}

function goTo(page) {
  document.getElementById('registerPage').style.display = page === 'register' ? 'flex' : 'none';
  document.getElementById('loginPage').style.display    = page === 'login'    ? 'flex' : 'none';
  document.getElementById('app').style.display          = 'none';
  clearAllErrors();
}

function handleRegister() {
  clearAllErrors();

  var name    = document.getElementById('reg_name').value.trim();
  var email   = document.getElementById('reg_email').value.trim().toLowerCase();
  var pass    = document.getElementById('reg_pass').value;
  var confirm = document.getElementById('reg_confirm').value;
  var ok = true;

  if (!name)                         { showErr('reg_name',    'reg_name_err');    ok = false; }
  if (!email || !validEmail(email))  { showErr('reg_email',   'reg_email_err');   ok = false; }
  if (pass.length < 6)               { showErr('reg_pass',    'reg_pass_err');    ok = false; }
  if (pass !== confirm)              { showErr('reg_confirm', 'reg_confirm_err'); ok = false; }

  if (!ok) return;

  var users = getUsers();
  if (users[email]) {
    var errEl = document.getElementById('reg_email_err');
    errEl.textContent = 'An account with this email already exists';
    errEl.classList.add('visible');
    document.getElementById('reg_email').classList.add('has-error');
    return;
  }

  users[email] = { name, email, pass };
  saveUsers(users);

  document.getElementById('reg_name').value    = '';
  document.getElementById('reg_email').value   = '';
  document.getElementById('reg_pass').value    = '';
  document.getElementById('reg_confirm').value = '';
  resetStrengthBars();

  showSuccess('🎉 Account created successfully! Redirecting to login...');
  setTimeout(function() {
    goTo('login');
    document.getElementById('login_email').value = email;
  }, 1800);
}

function handleLogin() {
  clearAllErrors();

  var email = document.getElementById('login_email').value.trim().toLowerCase();
  var pass  = document.getElementById('login_pass').value;
  var ok = true;

  if (!email) {
    showErr('login_email', 'login_email_err');
    document.getElementById('login_email_err').textContent = 'Email is required';
    ok = false;
  }
  if (!pass) {
    showErr('login_pass', 'login_pass_err');
    document.getElementById('login_pass_err').textContent = 'Password is required';
    ok = false;
  }

  if (!ok) return;

  var users = getUsers();

  if (!users[email]) {
    showErr('login_email', 'login_email_err');
    document.getElementById('login_email_err').textContent = 'No account found with this email';
    return;
  }

  if (users[email].pass !== pass) {
    showErr('login_pass', 'login_pass_err');
    document.getElementById('login_pass_err').textContent = 'Wrong password';
    return;
  }

  localStorage.setItem('ft_session', JSON.stringify({ email, name: users[email].name }));
  bootApp(email);
  toast('Welcome back, ' + users[email].name.split(' ')[0] + '! 👋');
}

function bootApp(email) {
  loggedIn = email;

  var users = getUsers();
  var name  = users[email].name;

  txns = JSON.parse(localStorage.getItem('ft_txns_' + email) || '[]');
  sym  = localStorage.getItem('ft_curr_' + email) || '₹';

  document.getElementById('s_dark').checked       = localStorage.getItem('ft_dark') === '1';
  document.getElementById('s_currency').value     = sym;
  document.getElementById('s_name').value         = name;
  document.getElementById('t_date').value         = todayStr();

  var initials = name.split(' ').map(function(w) { return w[0]; }).join('').toUpperCase().slice(0, 2);
  document.getElementById('avatarEl').textContent   = initials;
  document.getElementById('greetingEl').textContent = name.split(' ')[0];

  document.getElementById('registerPage').style.display = 'none';
  document.getElementById('loginPage').style.display    = 'none';
  document.getElementById('app').style.display          = '';

  refresh();
}

function handleLogout() {
  localStorage.removeItem('ft_session');
  txns     = [];
  loggedIn = null;

  if (activeChart) { activeChart.destroy(); activeChart = null; }

  document.getElementById('app').style.display = 'none';
  goTo('login');
}

function switchSection(which) {
  document.getElementById('dashboardSection').classList.remove('visible');
  document.getElementById('settingsSection').classList.remove('visible');
  document.getElementById('navDashBtn').classList.remove('active');
  document.getElementById('navSettingsBtn').classList.remove('active');

  document.getElementById(which + 'Section').classList.add('visible');
  document.getElementById(which === 'dashboard' ? 'navDashBtn' : 'navSettingsBtn').classList.add('active');
}

function openAddModal() {
  document.getElementById('modalOverlay').classList.add('open');
  document.getElementById('t_desc').focus();
  document.getElementById('t_date').value = todayStr();
  setType('income');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  document.getElementById('t_desc').value     = '';
  document.getElementById('t_amount').value   = '';
  document.getElementById('t_category').value = '';
  document.getElementById('t_date').value     = todayStr();
}

function overlayClick(e) {
  if (e.target === document.getElementById('modalOverlay')) closeModal();
}

function setType(type) {
  txnType = type;
  var incBtn = document.getElementById('opt_income');
  var expBtn = document.getElementById('opt_expense');

  incBtn.className = 'type-opt';
  expBtn.className = 'type-opt';

  if (type === 'income') incBtn.classList.add('income');
  else                   expBtn.classList.add('expense');
}

function addTransaction() {
  var desc   = document.getElementById('t_desc').value.trim();
  var amount = parseFloat(document.getElementById('t_amount').value);
  var date   = document.getElementById('t_date').value;
  var cat    = document.getElementById('t_category').value;

  if (!desc)               { toast('Add a description');    return; }
  if (!amount || amount <= 0) { toast('Enter a valid amount'); return; }
  if (!date)               { toast('Pick a date');          return; }
  if (!cat)                { toast('Select a category');    return; }

  txns.push({ id: Date.now(), type: txnType, desc, amount, date, category: cat });
  saveTxns();
  closeModal();
  refresh();
  toast(txnType === 'income' ? '✅ Income added' : '✅ Expense saved');
}

function deleteTxn(id) {
  txns = txns.filter(function(t) { return t.id !== id; });
  saveTxns();
  refresh();
  toast('Deleted');
}

function saveTxns() {
  localStorage.setItem('ft_txns_' + loggedIn, JSON.stringify(txns));
}

function applyFilter(f) {
  filter = f;
  ['all', 'income', 'expense'].forEach(function(n) {
    document.getElementById('fb_' + n).classList.remove('on');
  });
  document.getElementById('fb_' + f).classList.add('on');
  buildTable();
}

function refresh() {
  updateCards();
  buildTable();
  drawChart();
}

function updateCards() {
  var income = 0, expense = 0;
  txns.forEach(function(t) {
    if (t.type === 'income') income  += t.amount;
    else                     expense += t.amount;
  });

  var balance  = income - expense;
  var incCount = txns.filter(function(t) { return t.type === 'income'; }).length;
  var expCount = txns.filter(function(t) { return t.type === 'expense'; }).length;
  var saveRate = income > 0 ? Math.round((balance / income) * 100) : 0;

  document.getElementById('c_balance').textContent       = money(balance);
  document.getElementById('c_income').textContent        = money(income);
  document.getElementById('c_expense').textContent       = money(expense);
  document.getElementById('c_total').textContent         = txns.length;
  document.getElementById('c_income_count').textContent  = incCount + (incCount === 1 ? ' entry' : ' entries');
  document.getElementById('c_expense_count').textContent = expCount + (expCount === 1 ? ' entry' : ' entries');
  document.getElementById('c_savings').textContent       = saveRate + '% saved';
  document.getElementById('c_balance_hint').textContent  = balance >= 0 ? "you're doing great 🎉" : "spending more than earning ⚠️";
}

function buildTable() {
  var container = document.getElementById('tableArea');

  var data = txns.slice();
  if (filter === 'income')  data = data.filter(function(t) { return t.type === 'income'; });
  if (filter === 'expense') data = data.filter(function(t) { return t.type === 'expense'; });

  data.sort(function(a, b) { return new Date(b.date) - new Date(a.date); });

  if (!data.length) {
    container.innerHTML = '<div class="empty-box"><div class="icon">🧾</div><div class="title">No transactions here</div><div class="sub">Hit <strong>+ Add</strong> to log one.</div></div>';
    return;
  }

  var rows = data.map(function(t) {
    var amtClass = t.type === 'income' ? 'green' : 'red';
    var sign     = t.type === 'income' ? '+' : '−';
    return '<tr>' +
      '<td style="color:var(--muted);font-size:12.5px">' + fmtDate(t.date) + '</td>' +
      '<td style="font-weight:500">' + esc(t.desc) + '</td>' +
      '<td><span class="pill cat">' + esc(t.category) + '</span></td>' +
      '<td><span class="pill ' + t.type + '">' + (t.type === 'income' ? '▲ Income' : '▼ Expense') + '</span></td>' +
      '<td class="amount-cell ' + amtClass + '">' + sign + money(t.amount) + '</td>' +
      '<td><button class="del-btn" onclick="deleteTxn(' + t.id + ')">✕</button></td>' +
    '</tr>';
  }).join('');

  container.innerHTML =
    '<table>' +
      '<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th>Amount</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
    '</table>';
}

function drawChart() {
  var canvas = document.getElementById('myChart');
  var ctx    = canvas.getContext('2d');

  if (activeChart) { activeChart.destroy(); activeChart = null; }
  if (!txns.length) return;

  var byDate = {};
  txns.forEach(function(t) {
    if (!byDate[t.date]) byDate[t.date] = { income: 0, expense: 0 };
    byDate[t.date][t.type] += t.amount;
  });

  var dates    = Object.keys(byDate).sort().slice(-12);
  var incomes  = dates.map(function(d) { return byDate[d].income; });
  var expenses = dates.map(function(d) { return byDate[d].expense; });
  var labels   = dates.map(function(d) { return fmtDateShort(d); });

  var dark    = document.body.classList.contains('dark');
  var gridClr = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
  var tickClr = dark ? '#8a8fad' : '#6c7199';

  activeChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Income',  data: incomes,  backgroundColor: 'rgba(22, 163, 74, 0.72)',  borderRadius: 5, borderSkipped: false },
        { label: 'Expense', data: expenses, backgroundColor: 'rgba(220, 38, 38, 0.68)',  borderRadius: 5, borderSkipped: false }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: function(ctx) { return '  ' + ctx.dataset.label + ': ' + money(ctx.parsed.y); } } }
      },
      scales: {
        x: { grid: { color: gridClr }, ticks: { color: tickClr, font: { size: 11 } } },
        y: {
          grid: { color: gridClr },
          ticks: { color: tickClr, font: { size: 11 }, callback: function(v) { return sym + v.toLocaleString('en-IN'); } }
        }
      }
    }
  });
}

function saveName() {
  var newName = document.getElementById('s_name').value.trim();
  if (!newName) { toast('Type your name first'); return; }

  var users = getUsers();
  if (users[loggedIn]) { users[loggedIn].name = newName; saveUsers(users); }

  var session = JSON.parse(localStorage.getItem('ft_session') || '{}');
  session.name = newName;
  localStorage.setItem('ft_session', JSON.stringify(session));

  var initials = newName.split(' ').map(function(w) { return w[0]; }).join('').toUpperCase().slice(0, 2);
  document.getElementById('avatarEl').textContent   = initials;
  document.getElementById('greetingEl').textContent = newName.split(' ')[0];

  toast('✅ Name updated');
}

function changeCurrency() {
  sym = document.getElementById('s_currency').value;
  localStorage.setItem('ft_curr_' + loggedIn, sym);
  refresh();
  toast('Currency changed to ' + sym);
}

function toggleDark() {
  var isDark = document.getElementById('s_dark').checked;
  document.body.classList.toggle('dark', isDark);
  localStorage.setItem('ft_dark', isDark ? '1' : '0');
  setTimeout(drawChart, 40);
}

function resetData() {
  localStorage.removeItem('ft_txns_' + loggedIn);
  localStorage.removeItem('ft_curr_' + loggedIn);
  txns = [];
  sym  = '₹';
  document.getElementById('s_currency').value = '₹';
  refresh();
  toast('🗑️ All data cleared');
}

function updateStrength() {
  var pw    = document.getElementById('reg_pass').value;
  var score = 0;

  if (pw.length >= 6)  score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;

  var colors = ['#dc2626', '#f97316', '#eab308', '#16a34a'];
  var labels = ['Weak', 'Fair', 'Good', 'Strong'];

  for (var i = 1; i <= 4; i++) {
    document.getElementById('bar' + i).style.background = i <= score ? colors[score - 1] : 'var(--border)';
  }

  var txt = document.getElementById('strength_text');
  if (!pw.length) {
    txt.textContent = '';
  } else {
    txt.textContent = labels[score - 1] || 'Too short';
    txt.style.color = colors[score - 1] || 'var(--muted)';
  }
}

function resetStrengthBars() {
  for (var i = 1; i <= 4; i++) document.getElementById('bar' + i).style.background = 'var(--border)';
  document.getElementById('strength_text').textContent = '';
}

function showSuccess(msg) {
  var el = document.getElementById('successAlert');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(function() { el.classList.remove('show'); }, 3000);
}

function toast(msg) {
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(function() { el.classList.remove('show'); }, 2500);
}

function showErr(inputId, errId) {
  document.getElementById(inputId).classList.add('has-error');
  document.getElementById(errId).classList.add('visible');
}

function clearAllErrors() {
  document.querySelectorAll('.has-error').forEach(function(el) { el.classList.remove('has-error'); });
  document.querySelectorAll('.err-msg').forEach(function(el)   { el.classList.remove('visible'); });
}

function money(n) {
  return sym + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function fmtDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtDateShort(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function validEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

function esc(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

init();