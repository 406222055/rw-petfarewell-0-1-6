const money = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  maximumFractionDigits: 0
});

const state = {
  dashboard: null,
  statusFilter: 'all',
  activeOrderId: null,
  actionType: null
};

const els = {
  activeOrders: document.querySelector('#activeOrders'),
  todayAppointments: document.querySelector('#todayAppointments'),
  paidAmount: document.querySelector('#paidAmount'),
  receivable: document.querySelector('#receivable'),
  packageSelect: document.querySelector('#packageSelect'),
  statusFilter: document.querySelector('#statusFilter'),
  orderList: document.querySelector('#orderList'),
  orderForm: document.querySelector('#orderForm'),
  formMessage: document.querySelector('#formMessage'),
  refreshBtn: document.querySelector('#refreshBtn'),
  dialog: document.querySelector('#actionDialog'),
  actionForm: document.querySelector('#actionForm'),
  dialogTitle: document.querySelector('#dialogTitle'),
  dialogBody: document.querySelector('#dialogBody'),
  dialogSubmit: document.querySelector('#dialogSubmit')
};

function formatDateTime(value) {
  if (!value) return '未填写';
  const normalized = value.length === 16 ? `${value}:00` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || '请求失败');
  }
  return payload;
}

async function loadDashboard() {
  state.dashboard = await request('/api/dashboard');
  render();
}

function renderStats() {
  const stats = state.dashboard.stats;
  els.activeOrders.textContent = stats.activeOrders;
  els.todayAppointments.textContent = stats.todayAppointments;
  els.paidAmount.textContent = money.format(stats.paid);
  els.receivable.textContent = money.format(stats.receivable);
}

function renderOptions() {
  const currentPackage = els.packageSelect.value;
  els.packageSelect.innerHTML = state.dashboard.servicePackages
    .map(item => `<option value="${item.id}">${escapeHtml(item.name)} ${money.format(item.price)}</option>`)
    .join('');
  if (currentPackage) {
    els.packageSelect.value = currentPackage;
  }

  const currentStatus = els.statusFilter.value || 'all';
  els.statusFilter.innerHTML = [
    '<option value="all">全部状态</option>',
    ...Object.entries(state.dashboard.statuses).map(
      ([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`
    )
  ].join('');
  els.statusFilter.value = currentStatus;
}

function renderOrders() {
  const orders = state.dashboard.orders.filter(order => {
    return state.statusFilter === 'all' || order.status === state.statusFilter;
  });

  if (!orders.length) {
    els.orderList.innerHTML = '<p class="empty">暂无符合条件的服务订单</p>';
    return;
  }

  els.orderList.innerHTML = orders.map(order => {
    const latestFollow = order.followUps.slice(-2).reverse();
    const packageIncludes = order.package.includes.map(item => `<span class="pill">${escapeHtml(item)}</span>`).join('');
    const followHtml = latestFollow.length
      ? latestFollow.map(item => `<li>${escapeHtml(item.content)}<br><small>${formatDateTime(item.createdAt)}</small></li>`).join('')
      : '<li>还没有关怀或交接记录</li>';

    return `
      <article class="order-card">
        <div class="order-main">
          <div>
            <h3>${escapeHtml(order.pet.name)} · ${escapeHtml(order.customer.name)}</h3>
            <p class="meta">
              <span>${escapeHtml(order.customer.phone)}</span>
              <span>${escapeHtml(order.pet.species)} ${escapeHtml(order.pet.breed || '')}</span>
              <span>${escapeHtml(order.pickupMethod)}</span>
              <span>${formatDateTime(order.appointmentAt)}</span>
            </p>
          </div>
          <div class="money">
            <strong>${money.format(order.amount)}</strong>
            <span>已收 ${money.format(order.paidAmount)} / 待收 ${money.format(order.balance)}</span>
            <span class="pill">${escapeHtml(order.statusLabel)}</span>
          </div>
        </div>
        <div class="meta">${packageIncludes}</div>
        <ul class="timeline">${followHtml}</ul>
        <div class="card-actions">
          <button class="primary-btn" data-action="status" data-id="${order.id}">推进状态</button>
          <button data-action="payment" data-id="${order.id}">记录收款</button>
          <button data-action="follow" data-id="${order.id}">关怀跟进</button>
        </div>
      </article>
    `;
  }).join('');
}

function render() {
  renderStats();
  renderOptions();
  renderOrders();
}

function formPayload(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function handleOrderSubmit(event) {
  event.preventDefault();
  els.formMessage.textContent = '正在保存...';
  try {
    await request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(formPayload(els.orderForm))
    });
    els.orderForm.reset();
    els.formMessage.textContent = '预约已保存';
    await loadDashboard();
  } catch (error) {
    els.formMessage.textContent = error.message;
  }
}

function openDialog(type, orderId) {
  state.actionType = type;
  state.activeOrderId = orderId;
  const order = state.dashboard.orders.find(item => item.id === orderId);

  if (type === 'status') {
    els.dialogTitle.textContent = `推进状态 · ${order.pet.name}`;
    els.dialogBody.innerHTML = `
      <label>
        新状态
        <select name="status">
          ${Object.entries(state.dashboard.statuses).map(([value, label]) => (
            `<option value="${value}" ${value === order.status ? 'selected' : ''}>${escapeHtml(label)}</option>`
          )).join('')}
        </select>
      </label>
    `;
  }

  if (type === 'payment') {
    els.dialogTitle.textContent = `记录收款 · ${order.pet.name}`;
    els.dialogBody.innerHTML = `
      <label>
        收款金额
        <input name="amount" type="number" min="1" step="1" required placeholder="${order.balance || 1}" />
      </label>
      <label>
        收款方式
        <select name="method">
          <option>微信</option>
          <option>支付宝</option>
          <option>现金</option>
          <option>银行卡</option>
        </select>
      </label>
      <label>
        备注
        <input name="note" placeholder="尾款、补差价或退款说明" />
      </label>
    `;
  }

  if (type === 'follow') {
    els.dialogTitle.textContent = `关怀跟进 · ${order.pet.name}`;
    els.dialogBody.innerHTML = `
      <label>
        类型
        <select name="type">
          <option value="care">家属关怀</option>
          <option value="handover">交接记录</option>
          <option value="memorial">纪念品进度</option>
        </select>
      </label>
      <label>
        内容
        <textarea name="content" rows="4" required placeholder="记录沟通内容、交接事项或纪念品进度"></textarea>
      </label>
    `;
  }

  els.dialog.showModal();
}

async function handleDialogSubmit(event) {
  event.preventDefault();
  if (els.dialog.returnValue === 'cancel') return;

  const payload = formPayload(els.actionForm);
  const id = state.activeOrderId;
  const type = state.actionType;
  const url = type === 'status'
    ? `/api/orders/${id}/status`
    : type === 'payment'
      ? `/api/orders/${id}/payments`
      : `/api/orders/${id}/follow-ups`;
  const method = type === 'status' ? 'PATCH' : 'POST';

  try {
    await request(url, { method, body: JSON.stringify(payload) });
    els.dialog.close();
    await loadDashboard();
  } catch (error) {
    alert(error.message);
  }
}

els.orderForm.addEventListener('submit', handleOrderSubmit);
els.refreshBtn.addEventListener('click', loadDashboard);
els.statusFilter.addEventListener('change', event => {
  state.statusFilter = event.target.value;
  renderOrders();
});
els.orderList.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  openDialog(button.dataset.action, button.dataset.id);
});
els.actionForm.addEventListener('submit', handleDialogSubmit);

loadDashboard().catch(error => {
  els.orderList.innerHTML = `<p class="empty">${escapeHtml(error.message)}</p>`;
});
