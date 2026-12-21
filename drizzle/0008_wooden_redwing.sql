CREATE INDEX `closings_created_idx` ON `cash_closings` (`created_at`);--> statement-breakpoint
CREATE INDEX `orders_discount_idx` ON `orders` (`discount_status`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_delivered_idx` ON `orders` (`delivered_at`);--> statement-breakpoint
CREATE INDEX `products_name_idx` ON `products` (`name`);--> statement-breakpoint
CREATE INDEX `repair_delivered_idx` ON `repair_orders` (`delivered_at`);--> statement-breakpoint
CREATE INDEX `returns_created_idx` ON `returns` (`created_at`);--> statement-breakpoint
CREATE INDEX `staff_roles_role_idx` ON `staff_roles` (`role`,`email`);