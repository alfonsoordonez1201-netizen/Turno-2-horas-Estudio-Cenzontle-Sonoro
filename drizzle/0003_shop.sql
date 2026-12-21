CREATE TABLE `cash_closings` (
	`id` text PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`registered` real NOT NULL,
	`counted` real NOT NULL,
	`difference` real NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `closings_day_idx` ON `cash_closings` (`day`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `commands_at_idx` ON `commands` (`at`);--> statement-breakpoint
CREATE INDEX `commands_entity_idx` ON `commands` (`entity`,`entity_id`,`at`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `events_at_idx` ON `events` (`at`);--> statement-breakpoint
CREATE INDEX `events_command_idx` ON `events` (`command_id`);--> statement-breakpoint
CREATE TABLE `labor` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`fault` text NOT NULL,
	`price` integer NOT NULL,
	`minutes` integer NOT NULL
);
--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `order_items_product_idx` ON `order_items` (`product_id`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_number_idx` ON `orders` (`number`);--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_customer_idx` ON `orders` (`customer_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_email_idx` ON `orders` (`customer_email`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_route_idx` ON `orders` (`driver_id`,`delivery_day`,`delivery_window`);--> statement-breakpoint
CREATE INDEX `orders_slot_idx` ON `orders` (`delivery_day`,`delivery_window`,`status`);--> statement-breakpoint
CREATE INDEX `orders_expiry_idx` ON `orders` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `orders_channel_idx` ON `orders` (`channel`,`created_at`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `parts_code_idx` ON `parts` (`code`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `payments_created_idx` ON `payments` (`created_at`);--> statement-breakpoint
CREATE INDEX `payments_closing_idx` ON `payments` (`closing_id`,`method`);--> statement-breakpoint
CREATE INDEX `payments_order_idx` ON `payments` (`order_id`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `products_sku_idx` ON `products` (`sku`);--> statement-breakpoint
CREATE UNIQUE INDEX `products_serial_idx` ON `products` (`serial`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`,`name`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `proposals_status_idx` ON `proposals` (`status`,`type`,`created_at`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `purchases_created_idx` ON `purchases` (`created_at`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `repair_items_repair_idx` ON `repair_items` (`repair_id`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `repair_number_idx` ON `repair_orders` (`number`);--> statement-breakpoint
CREATE INDEX `repair_status_idx` ON `repair_orders` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `repair_customer_idx` ON `repair_orders` (`customer_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `repair_email_idx` ON `repair_orders` (`customer_email`,`created_at`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `returns_number_idx` ON `returns` (`number`);--> statement-breakpoint
CREATE INDEX `returns_status_idx` ON `returns` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `returns_order_idx` ON `returns` (`order_id`);--> statement-breakpoint
CREATE INDEX `returns_customer_idx` ON `returns` (`customer_user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `staff_roles` (
	`email` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`lead_days` integer NOT NULL
);
