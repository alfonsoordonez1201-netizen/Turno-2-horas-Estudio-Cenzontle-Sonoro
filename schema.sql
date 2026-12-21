CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`password` text,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` text,
	`refresh_token_expires_at` text,
	`scope` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX `accounts_user_id` ON `accounts` (`user_id`);
CREATE TABLE `rate_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);

CREATE UNIQUE INDEX `rate_limits_key_unique` ON `rate_limits` (`key`);
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token` text NOT NULL,
	`expires_at` text NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE UNIQUE INDEX `sessions_token_unique` ON `sessions` (`token`);
CREATE INDEX `sessions_user_id` ON `sessions` (`user_id`);
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);

CREATE UNIQUE INDEX `users_email_unique` ON `users` (lower("email"));
CREATE TABLE `verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);

CREATE INDEX `verifications_identifier` ON `verifications` (`identifier`);CREATE INDEX `users_email_key` ON `users` (lower(replace(substr("email", 1, instr("email", '@') - 1), '.', '') || substr("email", instr("email", '@'))));
CREATE INDEX `users_email` ON `users` (`email`);CREATE TABLE `cash_closings` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`registered` real NOT NULL,
	`counted` real NOT NULL,
	`difference` real NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` integer NOT NULL
);

CREATE INDEX `closings_day_idx` ON `cash_closings` (`day`);
CREATE TABLE `commands` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`actor` text NOT NULL,
	`at` integer NOT NULL,
	`expected_revision` integer,
	`data` text NOT NULL,
	`data_hash` text NOT NULL,
	`status` text NOT NULL,
	`result` text NOT NULL
);

CREATE INDEX `commands_at_idx` ON `commands` (`at`);
CREATE INDEX `commands_entity_idx` ON `commands` (`entity`,`entity_id`,`at`);
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`command_id` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`from_state` text DEFAULT '' NOT NULL,
	`to_state` text DEFAULT '' NOT NULL,
	`effect` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`at` integer NOT NULL,
	FOREIGN KEY (`command_id`) REFERENCES `commands`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `events_at_idx` ON `events` (`at`);
CREATE INDEX `events_command_idx` ON `events` (`command_id`);
CREATE TABLE `labor` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`fault` text NOT NULL,
	`price` integer NOT NULL,
	`minutes` integer NOT NULL
);

CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`product_id` text NOT NULL,
	`qty` integer NOT NULL,
	`unit_price` real NOT NULL,
	`unit_cost` real NOT NULL,
	`taken_from_stock` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);
CREATE INDEX `order_items_product_idx` ON `order_items` (`product_id`);
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`channel` text NOT NULL,
	`status` text NOT NULL,
	`customer_user_id` text,
	`customer_name` text NOT NULL,
	`customer_email` text DEFAULT '' NOT NULL,
	`customer_phone` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`zone` text,
	`delivery_day` text,
	`delivery_window` text,
	`driver_id` text,
	`delivery_fee` real DEFAULT 0 NOT NULL,
	`subtotal` real NOT NULL,
	`discount_pct` real DEFAULT 0 NOT NULL,
	`discount_amount` real DEFAULT 0 NOT NULL,
	`discount_status` text DEFAULT 'ninguno' NOT NULL,
	`total` real NOT NULL,
	`cost_total` real DEFAULT 0 NOT NULL,
	`margin_frozen` real DEFAULT 0 NOT NULL,
	`payment_method` text,
	`absent_count` integer DEFAULT 0 NOT NULL,
	`expires_at` integer,
	`delivered_at` integer,
	`revision` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);

CREATE UNIQUE INDEX `orders_number_idx` ON `orders` (`number`);
CREATE INDEX `orders_status_idx` ON `orders` (`status`,`created_at`);
CREATE INDEX `orders_customer_idx` ON `orders` (`customer_user_id`,`created_at`);
CREATE INDEX `orders_email_idx` ON `orders` (`customer_email`,`created_at`);
CREATE INDEX `orders_route_idx` ON `orders` (`driver_id`,`delivery_day`,`delivery_window`);
CREATE INDEX `orders_slot_idx` ON `orders` (`delivery_day`,`delivery_window`,`status`);
CREATE INDEX `orders_expiry_idx` ON `orders` (`status`,`expires_at`);
CREATE INDEX `orders_channel_idx` ON `orders` (`channel`,`created_at`);
CREATE TABLE `parts` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`compat` text DEFAULT '' NOT NULL,
	`price` integer NOT NULL,
	`avg_cost` real NOT NULL,
	`stock` integer DEFAULT 0 NOT NULL,
	`reserved` integer DEFAULT 0 NOT NULL,
	`supplier_id` text,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "parts_stock_chk" CHECK("parts"."stock" >= 0 and "parts"."reserved" >= 0 and "parts"."stock" >= "parts"."reserved")
);

CREATE UNIQUE INDEX `parts_code_idx` ON `parts` (`code`);
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text,
	`repair_id` text,
	`return_id` text,
	`channel` text NOT NULL,
	`method` text NOT NULL,
	`amount` real NOT NULL,
	`actor_id` text NOT NULL,
	`closing_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `payments_created_idx` ON `payments` (`created_at`);
CREATE INDEX `payments_closing_idx` ON `payments` (`closing_id`,`method`);
CREATE INDEX `payments_order_idx` ON `payments` (`order_id`);
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`sku` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`compat` text DEFAULT '' NOT NULL,
	`price` integer NOT NULL,
	`avg_cost` real NOT NULL,
	`stock_vitrina` integer DEFAULT 0 NOT NULL,
	`stock_bodega` integer DEFAULT 0 NOT NULL,
	`reserved` integer DEFAULT 0 NOT NULL,
	`stock_min` integer DEFAULT 0 NOT NULL,
	`serial` text,
	`supplier_id` text,
	`revision` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "products_stock_chk" CHECK("products"."stock_vitrina" >= 0 and "products"."stock_bodega" >= 0 and "products"."reserved" >= 0 and "products"."stock_vitrina" + "products"."stock_bodega" >= "products"."reserved")
);

CREATE UNIQUE INDEX `products_sku_idx` ON `products` (`sku`);
CREATE UNIQUE INDEX `products_serial_idx` ON `products` (`serial`);
CREATE INDEX `products_category_idx` ON `products` (`category`,`name`);
CREATE TABLE `proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`qty` integer,
	`amount` real,
	`note` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`proposed_by` text NOT NULL,
	`reviewed_by` text,
	`review_note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);

CREATE INDEX `proposals_status_idx` ON `proposals` (`status`,`type`,`created_at`);
CREATE TABLE `purchases` (
	`id` text PRIMARY KEY NOT NULL,
	`supplier_id` text NOT NULL,
	`product_id` text,
	`part_id` text,
	`qty` integer NOT NULL,
	`unit_cost` real NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`part_id`) REFERENCES `parts`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `purchases_created_idx` ON `purchases` (`created_at`);
CREATE TABLE `repair_items` (
	`id` text PRIMARY KEY NOT NULL,
	`repair_id` text NOT NULL,
	`kind` text NOT NULL,
	`ref_id` text NOT NULL,
	`name` text NOT NULL,
	`qty` integer DEFAULT 1 NOT NULL,
	`unit_price` real NOT NULL,
	`unit_cost` real DEFAULT 0 NOT NULL,
	`consumed` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`repair_id`) REFERENCES `repair_orders`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `repair_items_repair_idx` ON `repair_items` (`repair_id`);
CREATE TABLE `repair_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`status` text NOT NULL,
	`customer_user_id` text,
	`customer_name` text NOT NULL,
	`customer_email` text DEFAULT '' NOT NULL,
	`customer_phone` text DEFAULT '' NOT NULL,
	`model` text NOT NULL,
	`fault` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`photos` text DEFAULT '[]' NOT NULL,
	`estimate_min` integer,
	`estimate_max` integer,
	`diagnosis` text DEFAULT '' NOT NULL,
	`quote_total` real DEFAULT 0 NOT NULL,
	`cost_total` real DEFAULT 0 NOT NULL,
	`original_repair_id` text,
	`warranty` integer DEFAULT 0 NOT NULL,
	`approved_at` integer,
	`ready_at` integer,
	`delivered_at` integer,
	`revision` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);

CREATE UNIQUE INDEX `repair_number_idx` ON `repair_orders` (`number`);
CREATE INDEX `repair_status_idx` ON `repair_orders` (`status`,`created_at`);
CREATE INDEX `repair_customer_idx` ON `repair_orders` (`customer_user_id`,`created_at`);
CREATE INDEX `repair_email_idx` ON `repair_orders` (`customer_email`,`created_at`);
CREATE TABLE `returns` (
	`id` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`order_id` text NOT NULL,
	`item_id` text NOT NULL,
	`qty` integer NOT NULL,
	`status` text NOT NULL,
	`reason` text NOT NULL,
	`unused` integer DEFAULT 0 NOT NULL,
	`packaging` integer DEFAULT 0 NOT NULL,
	`customer_user_id` text,
	`channel` text NOT NULL,
	`refund_amount` real,
	`disposition` text,
	`credit_note` text,
	`review_note` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `order_items`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE UNIQUE INDEX `returns_number_idx` ON `returns` (`number`);
CREATE INDEX `returns_status_idx` ON `returns` (`status`,`created_at`);
CREATE INDEX `returns_order_idx` ON `returns` (`order_id`);
CREATE INDEX `returns_customer_idx` ON `returns` (`customer_user_id`,`created_at`);
CREATE TABLE `staff_roles` (
	`email` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL
);

CREATE TABLE `suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`lead_days` integer NOT NULL
);
CREATE INDEX `parts_supplier_idx` ON `parts` (`supplier_id`);
CREATE INDEX `products_supplier_idx` ON `products` (`supplier_id`);
CREATE INDEX `purchases_product_idx` ON `purchases` (`product_id`);
CREATE INDEX `purchases_supplier_idx` ON `purchases` (`supplier_id`);
CREATE INDEX `returns_item_idx` ON `returns` (`item_id`);CREATE INDEX `purchases_part_idx` ON `purchases` (`part_id`);ALTER TABLE `orders` ADD `kind` text DEFAULT 'entrega' NOT NULL;CREATE INDEX `labor_fault_idx` ON `labor` (`fault`);CREATE INDEX `closings_created_idx` ON `cash_closings` (`created_at`);
CREATE INDEX `orders_discount_idx` ON `orders` (`discount_status`,`created_at`);
CREATE INDEX `orders_delivered_idx` ON `orders` (`delivered_at`);
CREATE INDEX `products_name_idx` ON `products` (`name`);
CREATE INDEX `repair_delivered_idx` ON `repair_orders` (`delivered_at`);
CREATE INDEX `returns_created_idx` ON `returns` (`created_at`);
CREATE INDEX `staff_roles_role_idx` ON `staff_roles` (`role`,`email`);