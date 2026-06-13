CREATE TABLE customers (
  id VARCHAR(80) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  address VARCHAR(255),
  note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX idx_customers_phone ON customers (phone);

CREATE TABLE pets (
  id VARCHAR(80) PRIMARY KEY,
  customer_id VARCHAR(80) NOT NULL,
  name VARCHAR(80) NOT NULL,
  species VARCHAR(40) NOT NULL,
  breed VARCHAR(80),
  age VARCHAR(40),
  weight VARCHAR(40),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pets_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
);

CREATE INDEX idx_pets_customer_id ON pets (customer_id);

CREATE TABLE service_packages (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  duration VARCHAR(40),
  includes TEXT NOT NULL,
  enabled BOOLEAN DEFAULT TRUE
);

CREATE TABLE orders (
  id VARCHAR(80) PRIMARY KEY,
  customer_id VARCHAR(80) NOT NULL,
  pet_id VARCHAR(80) NOT NULL,
  package_id VARCHAR(40) NOT NULL,
  appointment_at TIMESTAMP NOT NULL,
  pickup_method VARCHAR(80) NOT NULL,
  ceremony_room VARCHAR(80),
  status VARCHAR(40) NOT NULL DEFAULT 'scheduled',
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id),
  CONSTRAINT fk_orders_pet
    FOREIGN KEY (pet_id) REFERENCES pets (id),
  CONSTRAINT fk_orders_package
    FOREIGN KEY (package_id) REFERENCES service_packages (id),
  CONSTRAINT ck_orders_status
    CHECK (status IN ('scheduled', 'picked_up', 'farewell', 'cremating', 'ashes_ready', 'completed', 'cancelled'))
);

CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_appointment_at ON orders (appointment_at);
CREATE INDEX idx_orders_customer_id ON orders (customer_id);

CREATE TABLE payments (
  id VARCHAR(80) PRIMARY KEY,
  order_id VARCHAR(80) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  method VARCHAR(40) NOT NULL,
  paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  note VARCHAR(255),
  CONSTRAINT fk_payments_order
    FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT ck_payments_amount
    CHECK (amount > 0)
);

CREATE INDEX idx_payments_order_id ON payments (order_id);

CREATE TABLE follow_ups (
  id VARCHAR(80) PRIMARY KEY,
  order_id VARCHAR(80) NOT NULL,
  type VARCHAR(40) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_follow_ups_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
);

CREATE INDEX idx_follow_ups_order_id ON follow_ups (order_id);

INSERT INTO service_packages (id, name, price, duration, includes) VALUES
  ('basic', '基础送别', 980.00, '半日', '遗体接送,单独火化,基础骨灰盒,影像留存'),
  ('comfort', '温情告别', 1680.00, '1日', '上门接送,告别间布置,单独火化,纪念相框,爪印留念'),
  ('memorial', '纪念仪式', 2680.00, '1-2日', '专属顾问,告别仪式,单独火化,定制骨灰罐,纪念视频');
