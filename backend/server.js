const http = require('http');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const PORT = Number(process.env.PORT || 4177);
const DATA_FILE = path.join(__dirname, 'data', 'store.json');
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const servicePackages = [
  {
    id: 'basic',
    name: '基础送别',
    price: 980,
    duration: '半日',
    includes: ['遗体接送', '单独火化', '基础骨灰盒', '影像留存']
  },
  {
    id: 'comfort',
    name: '温情告别',
    price: 1680,
    duration: '1日',
    includes: ['上门接送', '告别间布置', '单独火化', '纪念相框', '爪印留念']
  },
  {
    id: 'memorial',
    name: '纪念仪式',
    price: 2680,
    duration: '1-2日',
    includes: ['专属顾问', '告别仪式', '单独火化', '定制骨灰罐', '纪念视频']
  }
];

const defaultStore = {
  customers: [
    {
      id: 'cus-001',
      name: '林女士',
      phone: '13800000001',
      address: '锦江区春熙路附近',
      note: '希望预约傍晚时间'
    }
  ],
  pets: [
    {
      id: 'pet-001',
      customerId: 'cus-001',
      name: '小橘',
      species: '猫',
      breed: '橘猫',
      age: '9岁',
      weight: '5kg'
    }
  ],
  orders: [
    {
      id: 'ord-001',
      customerId: 'cus-001',
      petId: 'pet-001',
      packageId: 'comfort',
      appointmentAt: '2026-06-13T17:00',
      pickupMethod: '上门接送',
      ceremonyRoom: '静安告别间',
      status: 'scheduled',
      amount: 1680,
      paidAmount: 500,
      createdAt: '2026-06-12T10:00:00.000Z',
      updatedAt: '2026-06-12T10:00:00.000Z'
    }
  ],
  payments: [
    {
      id: 'pay-001',
      orderId: 'ord-001',
      amount: 500,
      method: '微信',
      paidAt: '2026-06-12T10:30:00.000Z',
      note: '预约定金'
    }
  ],
  followUps: [
    {
      id: 'fol-001',
      orderId: 'ord-001',
      type: 'care',
      content: '已确认上门时间，提醒家属准备常用毯子和照片。',
      createdAt: '2026-06-12T11:00:00.000Z'
    }
  ]
};

const statusLabels = {
  scheduled: '已预约',
  picked_up: '已接宠',
  farewell: '告别中',
  cremating: '火化中',
  ashes_ready: '骨灰待领取',
  completed: '已完成',
  cancelled: '已取消'
};

function ensureStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultStore, null, 2));
  }
}

function readStore() {
  ensureStore();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error('请求内容过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error('JSON 格式不正确'));
      }
    });
  });
}

function normalizePhone(phone) {
  return String(phone || '').replace(/\s/g, '');
}

function requireFields(payload, fields) {
  const missing = fields.filter(field => !String(payload[field] || '').trim());
  if (missing.length) {
    throw new Error(`缺少必填字段：${missing.join(', ')}`);
  }
}

function buildOrderView(store, order) {
  const customer = store.customers.find(item => item.id === order.customerId);
  const pet = store.pets.find(item => item.id === order.petId);
  const servicePackage = servicePackages.find(item => item.id === order.packageId);
  const payments = store.payments.filter(item => item.orderId === order.id);
  const followUps = store.followUps.filter(item => item.orderId === order.id);

  return {
    ...order,
    statusLabel: statusLabels[order.status] || order.status,
    customer,
    pet,
    package: servicePackage,
    payments,
    followUps,
    balance: Math.max(0, order.amount - order.paidAmount)
  };
}

function getCustomerProfile(store, customerId) {
  const customer = store.customers.find(item => item.id === customerId);
  if (!customer) {
    throw new Error('家属不存在');
  }
  const pets = store.pets.filter(item => item.customerId === customerId);
  const orders = store.orders
    .filter(item => item.customerId === customerId)
    .map(order => buildOrderView(store, order))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { customer, pets, orders };
}

function getDashboard(store) {
  const orders = store.orders.map(order => buildOrderView(store, order));
  const activeOrders = orders.filter(order => !['completed', 'cancelled'].includes(order.status));
  const receivable = orders.reduce((sum, order) => sum + order.balance, 0);
  const paid = orders.reduce((sum, order) => sum + order.paidAmount, 0);
  const today = new Date().toISOString().slice(0, 10);
  const todayAppointments = orders.filter(order => String(order.appointmentAt || '').startsWith(today));

  return {
    stats: {
      activeOrders: activeOrders.length,
      todayAppointments: todayAppointments.length,
      receivable,
      paid
    },
    servicePackages,
    statuses: statusLabels,
    orders: orders.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  };
}

function createOrder(store, payload) {
  requireFields(payload, ['customerName', 'phone', 'petName', 'species', 'packageId', 'appointmentAt']);

  const servicePackage = servicePackages.find(item => item.id === payload.packageId);
  if (!servicePackage) {
    throw new Error('服务套餐不存在');
  }

  const phone = normalizePhone(payload.phone);
  let customer = store.customers.find(item => normalizePhone(item.phone) === phone);
  if (!customer) {
    customer = {
      id: `cus-${randomUUID()}`,
      name: payload.customerName.trim(),
      phone,
      address: String(payload.address || '').trim(),
      note: String(payload.customerNote || '').trim()
    };
    store.customers.push(customer);
  } else {
    customer.name = payload.customerName.trim();
    customer.address = String(payload.address || customer.address || '').trim();
    customer.note = String(payload.customerNote || customer.note || '').trim();
  }

  const pet = {
    id: `pet-${randomUUID()}`,
    customerId: customer.id,
    name: payload.petName.trim(),
    species: payload.species.trim(),
    breed: String(payload.breed || '').trim(),
    age: String(payload.age || '').trim(),
    weight: String(payload.weight || '').trim()
  };
  store.pets.push(pet);

  const now = new Date().toISOString();
  const deposit = Number(payload.deposit || 0);
  const order = {
    id: `ord-${randomUUID()}`,
    customerId: customer.id,
    petId: pet.id,
    packageId: servicePackage.id,
    appointmentAt: payload.appointmentAt,
    pickupMethod: String(payload.pickupMethod || '到店送别').trim(),
    ceremonyRoom: String(payload.ceremonyRoom || '').trim(),
    status: 'scheduled',
    amount: servicePackage.price,
    paidAmount: deposit > 0 ? deposit : 0,
    createdAt: now,
    updatedAt: now
  };
  store.orders.push(order);

  if (deposit > 0) {
    store.payments.push({
      id: `pay-${randomUUID()}`,
      orderId: order.id,
      amount: deposit,
      method: String(payload.paymentMethod || '现金').trim(),
      paidAt: now,
      note: '预约收款'
    });
  }

  if (payload.followContent) {
    store.followUps.push({
      id: `fol-${randomUUID()}`,
      orderId: order.id,
      type: 'care',
      content: String(payload.followContent).trim(),
      createdAt: now
    });
  }

  return buildOrderView(store, order);
}

function updateOrderStatus(store, orderId, payload) {
  const order = store.orders.find(item => item.id === orderId);
  if (!order) {
    throw new Error('订单不存在');
  }
  if (!statusLabels[payload.status]) {
    throw new Error('订单状态不正确');
  }
  order.status = payload.status;
  order.updatedAt = new Date().toISOString();
  return buildOrderView(store, order);
}

function addPayment(store, orderId, payload) {
  const order = store.orders.find(item => item.id === orderId);
  if (!order) {
    throw new Error('订单不存在');
  }
  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('收款金额必须大于 0');
  }
  const payment = {
    id: `pay-${randomUUID()}`,
    orderId,
    amount,
    method: String(payload.method || '现金').trim(),
    paidAt: new Date().toISOString(),
    note: String(payload.note || '').trim()
  };
  store.payments.push(payment);
  order.paidAmount = store.payments
    .filter(item => item.orderId === order.id)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  order.updatedAt = new Date().toISOString();
  return buildOrderView(store, order);
}

function addFollowUp(store, orderId, payload) {
  const order = store.orders.find(item => item.id === orderId);
  if (!order) {
    throw new Error('订单不存在');
  }
  requireFields(payload, ['content']);
  const followUp = {
    id: `fol-${randomUUID()}`,
    orderId,
    type: String(payload.type || 'care').trim(),
    content: payload.content.trim(),
    createdAt: new Date().toISOString()
  };
  store.followUps.push(followUp);
  order.updatedAt = new Date().toISOString();
  return buildOrderView(store, order);
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  const filePath = path.normalize(path.join(FRONTEND_DIR, pathname));

  if (!filePath.startsWith(FRONTEND_DIR)) {
    sendError(res, 403, '禁止访问');
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendError(res, 404, '页面不存在');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml'
    }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
}

async function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const method = req.method || 'GET';

  if (!url.pathname.startsWith('/api/')) {
    serveStatic(req, res);
    return;
  }

  try {
    const store = readStore();

    if (method === 'GET' && url.pathname === '/api/dashboard') {
      sendJson(res, 200, getDashboard(store));
      return;
    }

    if (method === 'GET' && url.pathname === '/api/customers') {
      const keyword = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const results = keyword
        ? store.customers.filter(item => {
            const name = (item.name || '').toLowerCase();
            const phone = normalizePhone(item.phone);
            return name.includes(keyword) || phone.includes(keyword);
          })
        : store.customers;
      sendJson(res, 200, results);
      return;
    }

    const customerMatch = url.pathname.match(/^\/api\/customers\/([^/]+)$/);
    if (method === 'GET' && customerMatch) {
      const profile = getCustomerProfile(store, customerMatch[1]);
      sendJson(res, 200, profile);
      return;
    }

    if (method === 'POST' && url.pathname === '/api/orders') {
      const order = createOrder(store, await readBody(req));
      writeStore(store);
      sendJson(res, 201, order);
      return;
    }

    const statusMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
    if (method === 'PATCH' && statusMatch) {
      const order = updateOrderStatus(store, statusMatch[1], await readBody(req));
      writeStore(store);
      sendJson(res, 200, order);
      return;
    }

    const paymentMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/payments$/);
    if (method === 'POST' && paymentMatch) {
      const order = addPayment(store, paymentMatch[1], await readBody(req));
      writeStore(store);
      sendJson(res, 201, order);
      return;
    }

    const followMatch = url.pathname.match(/^\/api\/orders\/([^/]+)\/follow-ups$/);
    if (method === 'POST' && followMatch) {
      const order = addFollowUp(store, followMatch[1], await readBody(req));
      writeStore(store);
      sendJson(res, 201, order);
      return;
    }

    sendError(res, 404, '接口不存在');
  } catch (error) {
    sendError(res, 400, error.message || '请求处理失败');
  }
}

http.createServer(route).listen(PORT, () => {
  ensureStore();
  console.log(`rw-petfarewell running at http://localhost:${PORT}`);
});
