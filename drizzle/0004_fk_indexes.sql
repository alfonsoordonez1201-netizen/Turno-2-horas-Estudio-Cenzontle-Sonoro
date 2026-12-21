CREATE INDEX `parts_supplier_idx` ON `parts` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `products_supplier_idx` ON `products` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `purchases_product_idx` ON `purchases` (`product_id`);--> statement-breakpoint
CREATE INDEX `purchases_supplier_idx` ON `purchases` (`supplier_id`);--> statement-breakpoint
CREATE INDEX `returns_item_idx` ON `returns` (`item_id`);